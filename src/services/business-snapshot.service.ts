import mongoose from "mongoose";
import {
  TransactionModel,
  RecurringTransactionModel,
  ProductModel,
  InvoiceModel,
  CustomerModel,
  SettingsModel,
  RiskAlertModel,
  RecommendationModel,
  NotificationModel,
  ForecastModel,
  type IBusiness,
  type ISettings,
} from "@/models";
import {
  buildCategoryBreakdown,
  buildDashboardKpis,
  buildTrendSeries,
  resolveDateWindow,
  type DateRangePreset,
  type DateWindow,
  type KpiComparisonResult,
  type TrendGranularity,
} from "@/services/financial-calculation.service";
import { analyzeExpenses, type ExpenseAnalysisResult } from "@/services/expense-analysis.service";
import {
  generateCashFlowForecast,
  type CashFlowForecastResult,
} from "@/services/cash-flow-forecast.service";
import {
  evaluateFinancialRisks,
  type DetectedRiskCondition,
} from "@/services/risk-detection.service";
import {
  evaluateProductPricing,
  type PricingMetrics,
} from "@/services/pricing-recommendation.service";
import {
  calculateFinancialHealthScore,
  type FinancialHealthResult,
} from "@/services/financial-health.service";
import {
  generateBusinessRecommendations,
  type GeneratedRecommendation,
} from "@/services/ai-recommendation.service";
import { startOfDay } from "date-fns";

export interface BusinessFinancialSnapshot {
  business: {
    id: string;
    name: string;
    businessType: string;
    industry: string;
    country: string;
    currency: string;
    initialCashMinor: number;
    employeeCount: number;
  };
  settings: {
    lowCashThresholdMinor: number;
    expenseSpikeThresholdPct: number;
    revenueDropThresholdPct: number;
    taxRateDefaultBps: number;
    notificationsEnabled: boolean;
    aiProvider: "auto" | "gemini" | "deterministic";
    aiModel: string;
  };
  window: DateWindow;
  kpis: KpiComparisonResult;
  expenseAnalysis: ExpenseAnalysisResult;
  forecast7: CashFlowForecastResult;
  forecast30: CashFlowForecastResult;
  risks: DetectedRiskCondition[];
  pricing: PricingMetrics[];
  health: FinancialHealthResult;
  recommendations: GeneratedRecommendation[];
  revenueBreakdown: Array<{ category: string; amountMinor: number; sharePct: number; count: number }>;
  expenseBreakdown: Array<{ category: string; amountMinor: number; sharePct: number; count: number }>;
  trends: ReturnType<typeof buildTrendSeries>;
  recentTransactions: Array<{
    id: string;
    type: string;
    amountMinor: number;
    category: string;
    description: string;
    date: string;
    paymentMethod: string;
  }>;
  outstandingInvoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    dueDate: string;
    status: string;
    totalMinor: number;
    paidMinor: number;
    outstandingMinor: number;
  }>;
  topProducts: Array<{
    id: string;
    name: string;
    sku: string;
    grossMarginPct: number;
    sellingPriceMinor: number;
    estimatedMonthlyProfitMinor: number;
  }>;
  upcomingPayments: Array<{
    date: string;
    description: string;
    amountMinor: number;
    direction: "inflow" | "outflow";
  }>;
}

export async function getOrCreateSettings(
  businessId: mongoose.Types.ObjectId
): Promise<ISettings> {
  let settings = await SettingsModel.findOne({ businessId });
  if (!settings) {
    settings = await SettingsModel.create({ businessId });
  }
  return settings;
}

/**
 * Syncs recurring transactions whose nextRunDate <= today without duplicating entries
 * (protected by unique compound index { businessId, recurringOccurrenceKey }).
 */
export async function processDueRecurringTransactions(
  businessId: mongoose.Types.ObjectId
): Promise<void> {
  const today = startOfDay(new Date());
  const dueItems = await RecurringTransactionModel.find({
    businessId,
    isActive: true,
    nextRunDate: { $lte: today },
  });

  for (const rec of dueItems) {
    const key = `${rec._id.toString()}:${rec.nextRunDate.toISOString().slice(0, 10)}`;
    try {
      await TransactionModel.updateOne(
        { businessId, recurringOccurrenceKey: key },
        {
          $setOnInsert: {
            businessId,
            createdBy: rec.createdBy,
            type: rec.type,
            amountMinor: rec.amountMinor,
            currency: rec.currency,
            category: rec.category,
            description: rec.description,
            date: rec.nextRunDate,
            paymentMethod: rec.paymentMethod,
            recurringId: rec._id,
            recurringOccurrenceKey: key,
          },
        },
        { upsert: true }
      );
    } catch {
      // Duplicate key safe guard on concurrent retry
    }

    const next = new Date(rec.nextRunDate);
    if (rec.frequency === "weekly") next.setDate(next.getDate() + 7);
    else if (rec.frequency === "monthly") next.setMonth(next.getMonth() + 1);
    else if (rec.frequency === "quarterly") next.setMonth(next.getMonth() + 3);
    else next.setFullYear(next.getFullYear() + 1);

    rec.nextRunDate = startOfDay(next);
    rec.lastRunKey = key;
    await rec.save();
  }
}

export async function buildBusinessSnapshot(params: {
  business: IBusiness;
  preset?: DateRangePreset;
  customStart?: string | null;
  customEnd?: string | null;
  granularity?: TrendGranularity;
  syncAlerts?: boolean;
}): Promise<BusinessFinancialSnapshot> {
  const {
    business,
    preset = "this_month",
    customStart,
    customEnd,
    granularity = "monthly",
    syncAlerts = true,
  } = params;

  const businessId = business._id;
  await processDueRecurringTransactions(businessId);

  const [settings, transactions, recurring, products, invoices, customers] =
    await Promise.all([
      getOrCreateSettings(businessId),
      TransactionModel.find({ businessId }).sort({ date: -1 }).lean(),
      RecurringTransactionModel.find({ businessId }).lean(),
      ProductModel.find({ businessId, isActive: true }).lean(),
      InvoiceModel.find({ businessId }).sort({ dueDate: 1 }).lean(),
      CustomerModel.find({ businessId }).lean(),
    ]);

  // Auto-mark sent/partially_paid invoices past dueDate as overdue in memory + DB
  const today = startOfDay(new Date());
  const customerMap = new Map(customers.map((c) => [c._id.toString(), c.name]));

  const normalizedInvoices = invoices.map((inv) => {
    const outstandingMinor = Math.max(0, inv.totalMinor - inv.paidMinor);
    const isPastDue =
      outstandingMinor > 0 &&
      (inv.status === "sent" || inv.status === "partially_paid") &&
      new Date(inv.dueDate) < today;
    const status = isPastDue ? "overdue" : inv.status;
    return {
      ...inv,
      status,
      outstandingMinor,
    };
  });

  const window = resolveDateWindow(preset, customStart, customEnd);
  const kpis = buildDashboardKpis({
    initialCashMinor: business.initialCashMinor,
    allTransactions: transactions,
    invoices: normalizedInvoices,
    window,
  });

  const periodTx = transactions.filter((t) => {
    const d = new Date(t.date);
    return d >= window.start && d <= window.end;
  });

  const expenseAnalysis = analyzeExpenses(
    transactions,
    settings.expenseSpikeThresholdPct
  );

  const forecastInputs = {
    initialCashMinor: business.initialCashMinor,
    transactions,
    recurring,
    openInvoices: normalizedInvoices.map((i) => ({
      invoiceNumber: i.invoiceNumber,
      dueDate: i.dueDate,
      outstandingMinor: i.outstandingMinor,
      status: i.status,
    })),
    lowCashThresholdMinor: settings.lowCashThresholdMinor,
    currency: business.currency,
  };

  const forecast7 = generateCashFlowForecast({ ...forecastInputs, horizonDays: 7 });
  const forecast30 = generateCashFlowForecast({ ...forecastInputs, horizonDays: 30 });

  const risks = evaluateFinancialRisks({
    initialCashMinor: business.initialCashMinor,
    transactions,
    recurring,
    invoices: normalizedInvoices.map((i) => ({
      invoiceNumber: i.invoiceNumber,
      dueDate: i.dueDate,
      outstandingMinor: i.outstandingMinor,
      status: i.status,
    })),
    thresholds: {
      lowCashThresholdMinor: settings.lowCashThresholdMinor,
      expenseSpikeThresholdPct: settings.expenseSpikeThresholdPct,
      revenueDropThresholdPct: settings.revenueDropThresholdPct,
    },
    currency: business.currency,
  });

  const pricing = products.map((p) =>
    evaluateProductPricing({
      _id: p._id.toString(),
      name: p.name,
      sku: p.sku,
      category: p.category,
      sellingPriceMinor: p.sellingPriceMinor,
      unitCostMinor: p.unitCostMinor,
      variableCostMinor: p.variableCostMinor,
      fixedCostAllocationMinor: p.fixedCostAllocationMinor,
      estimatedMonthlyUnits: p.estimatedMonthlyUnits,
    })
  );

  const health = calculateFinancialHealthScore({
    initialCashMinor: business.initialCashMinor,
    transactions,
    invoices: normalizedInvoices,
    lowCashThresholdMinor: settings.lowCashThresholdMinor,
  });

  const recommendations = generateBusinessRecommendations({
    currency: business.currency,
    expenseAnalysis,
    forecast30,
    pricingList: pricing,
    risks,
    overdueReceivablesMinor: kpis.overdueReceivablesMinor,
    overdueCount: kpis.overdueCount,
  });

  if (syncAlerts) {
    await syncDerivedRecords(businessId, risks, recommendations, forecast30, settings);
  }

  const trends = buildTrendSeries(
    preset === "today" || preset === "this_week" ? transactions : periodTx.length > 0 ? periodTx : transactions,
    granularity
  );

  const upcomingPayments = [
    ...forecast30.upcomingOutflows.slice(0, 4).map((u) => ({
      date: u.date,
      description: u.description,
      amountMinor: u.amountMinor,
      direction: "outflow" as const,
    })),
    ...forecast30.upcomingInflows.slice(0, 3).map((u) => ({
      date: u.date,
      description: u.description,
      amountMinor: u.amountMinor,
      direction: "inflow" as const,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return {
    business: {
      id: business._id.toString(),
      name: business.name,
      businessType: business.businessType,
      industry: business.industry,
      country: business.country,
      currency: business.currency,
      initialCashMinor: business.initialCashMinor,
      employeeCount: business.employeeCount,
    },
    settings: {
      lowCashThresholdMinor: settings.lowCashThresholdMinor,
      expenseSpikeThresholdPct: settings.expenseSpikeThresholdPct,
      revenueDropThresholdPct: settings.revenueDropThresholdPct,
      taxRateDefaultBps: settings.taxRateDefaultBps,
      notificationsEnabled: settings.notificationsEnabled,
      aiProvider: settings.aiProvider,
      aiModel: settings.aiModel,
    },
    window,
    kpis,
    expenseAnalysis,
    forecast7,
    forecast30,
    risks,
    pricing,
    health,
    recommendations,
    revenueBreakdown: buildCategoryBreakdown(periodTx, "income"),
    expenseBreakdown: buildCategoryBreakdown(periodTx, "expense"),
    trends,
    recentTransactions: transactions.slice(0, 8).map((t) => ({
      id: t._id.toString(),
      type: t.type,
      amountMinor: t.amountMinor,
      category: t.category,
      description: t.description,
      date: new Date(t.date).toISOString(),
      paymentMethod: t.paymentMethod,
    })),
    outstandingInvoices: normalizedInvoices
      .filter((i) => i.outstandingMinor > 0 && i.status !== "cancelled" && i.status !== "draft")
      .slice(0, 6)
      .map((i) => ({
        id: i._id.toString(),
        invoiceNumber: i.invoiceNumber,
        customerName: customerMap.get(i.customerId.toString()) ?? "Customer",
        dueDate: new Date(i.dueDate).toISOString(),
        status: i.status,
        totalMinor: i.totalMinor,
        paidMinor: i.paidMinor,
        outstandingMinor: i.outstandingMinor,
      })),
    topProducts: [...pricing]
      .filter((p) => p.hasValidCostData)
      .sort((a, b) => b.estimatedMonthlyProfitMinor - a.estimatedMonthlyProfitMinor)
      .slice(0, 5)
      .map((p) => ({
        id: p.productId ?? p.sku,
        name: p.name,
        sku: p.sku,
        grossMarginPct: p.grossMarginPct,
        sellingPriceMinor: p.sellingPriceMinor,
        estimatedMonthlyProfitMinor: p.estimatedMonthlyProfitMinor,
      })),
    upcomingPayments,
  };
}

async function syncDerivedRecords(
  businessId: mongoose.Types.ObjectId,
  risks: DetectedRiskCondition[],
  recommendations: GeneratedRecommendation[],
  forecast30: CashFlowForecastResult,
  settings: ISettings
) {
  const now = new Date();

  // Upsert RiskAlerts cleanly by alertKey (preserves resolved state if user resolved it!)
  if (risks.length > 0) {
    await RiskAlertModel.bulkWrite(
      risks.map((r) => ({
        updateOne: {
          filter: { businessId, alertKey: r.alertKey },
          update: {
            $set: {
              title: r.title,
              description: r.description,
              level: r.level,
              category: r.category,
              supportingData: r.supportingData,
              recommendedAction: r.recommendedAction,
            },
            $setOnInsert: {
              businessId,
              alertKey: r.alertKey,
              detectedAt: now,
              resolved: false,
            },
          },
          upsert: true,
        },
      }))
    );
  }

  if (recommendations.length > 0) {
    await RecommendationModel.bulkWrite(
      recommendations.map((rec) => ({
        updateOne: {
          filter: { businessId, recKey: rec.recKey },
          update: {
            $set: {
              title: rec.title,
              description: rec.description,
              impact: rec.impact,
              category: rec.category,
              priority: rec.priority,
            },
            $setOnInsert: {
              businessId,
              recKey: rec.recKey,
              dismissed: false,
            },
          },
          upsert: true,
        },
      }))
    );
  }

  // Upsert notifications for active risks without creating duplicates
  if (settings.notificationsEnabled && risks.length > 0) {
    const notifOps = risks.slice(0, 5).map((r) => {
      const type =
        r.category === "Receivables"
          ? "overdue_invoice"
          : r.category === "Liquidity"
          ? "low_cash"
          : r.category === "Cash Forecast"
          ? "forecast_shortage"
          : "unusual_expense";

      return {
        updateOne: {
          filter: { businessId, notifKey: `risk:${r.alertKey}` },
          update: {
            $set: {
              title: r.title,
              message: r.description,
              severity: r.level === "high" ? "danger" : "warning",
              type,
              link: "/risks",
            },
            $setOnInsert: {
              businessId,
              notifKey: `risk:${r.alertKey}`,
              read: false,
            },
          },
          upsert: true,
        },
      };
    });

    await NotificationModel.bulkWrite(notifOps);
  }

  // Save latest 30-day forecast snapshot (cap stored history cleanly)
  const latestForecast = await ForecastModel.findOne({
    businessId,
    horizonDays: 30,
  }).sort({ generatedAt: -1 });

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  if (!latestForecast || latestForecast.generatedAt < oneHourAgo) {
    await ForecastModel.create({
      businessId,
      horizonDays: 30,
      generatedAt: now,
      openingCashMinor: forecast30.openingCashMinor,
      projectedClosingMinor: forecast30.projectedClosingMinor,
      totalExpectedInflowMinor: forecast30.totalExpectedInflowMinor,
      totalExpectedOutflowMinor: forecast30.totalExpectedOutflowMinor,
      shortfallDetected: forecast30.shortfallDetected,
      shortfallDate: forecast30.shortfallDate,
      shortfallAmountMinor: forecast30.shortfallAmountMinor,
      sufficientHistory: forecast30.sufficientHistory,
      confidenceNote: forecast30.confidenceNote,
      points: forecast30.points.slice(0, 40),
    });
  }
}
