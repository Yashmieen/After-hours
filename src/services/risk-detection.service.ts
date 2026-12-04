import { startOfMonth, endOfMonth, subMonths } from "date-fns";
import {
  calculateClosingCash,
  calculatePeriodTotals,
  type LedgerTransactionInput,
} from "@/services/financial-calculation.service";
import { analyzeExpenses } from "@/services/expense-analysis.service";
import {
  generateCashFlowForecast,
  type RecurringScheduleInput,
  type ScheduledInvoiceInflow,
} from "@/services/cash-flow-forecast.service";
import { computePctChange, formatMoney } from "@/lib/utils/money";
import type { RiskLevel } from "@/models/RiskAlert";

export interface DetectedRiskCondition {
  alertKey: string;
  title: string;
  description: string;
  level: RiskLevel;
  category: string;
  supportingData: Record<string, unknown>;
  recommendedAction: string;
}

export interface RiskThresholdsConfig {
  lowCashThresholdMinor: number;
  expenseSpikeThresholdPct: number;
  revenueDropThresholdPct: number;
}

export function evaluateFinancialRisks(params: {
  initialCashMinor: number;
  transactions: LedgerTransactionInput[];
  recurring: RecurringScheduleInput[];
  invoices: Array<ScheduledInvoiceInflow & { invoiceNumber: string; dueDate: Date | string }>;
  thresholds: RiskThresholdsConfig;
  currency?: string;
  referenceDate?: Date;
}): DetectedRiskCondition[] {
  const {
    initialCashMinor,
    transactions,
    recurring,
    invoices,
    thresholds,
    currency = "INR",
    referenceDate = new Date(),
  } = params;

  const risks: DetectedRiskCondition[] = [];

  // 1. Low cash balance check
  const cash = calculateClosingCash(initialCashMinor, transactions);
  if (cash.closingCashMinor < thresholds.lowCashThresholdMinor) {
    const level: RiskLevel =
      cash.closingCashMinor <= 0 ||
      cash.closingCashMinor < thresholds.lowCashThresholdMinor * 0.5
        ? "high"
        : "medium";
    risks.push({
      alertKey: "low_cash_balance",
      title: `Cash balance below ${formatMoney(thresholds.lowCashThresholdMinor, currency, { showZeroDecimals: false })} threshold`,
      description: `Available cash is ${formatMoney(cash.closingCashMinor, currency)}, which is below your configured safety floor of ${formatMoney(thresholds.lowCashThresholdMinor, currency)}.`,
      level,
      category: "Liquidity",
      supportingData: {
        availableCashMinor: cash.closingCashMinor,
        thresholdMinor: thresholds.lowCashThresholdMinor,
      },
      recommendedAction:
        "Accelerate collections on overdue invoices and defer non-essential capital purchases until buffer recovers.",
    });
  }

  // 2. Increasing operating expenses & unusual spending
  const expenseAnalysis = analyzeExpenses(
    transactions,
    thresholds.expenseSpikeThresholdPct,
    referenceDate
  );

  if (
    expenseAnalysis.monthOverMonthPct !== null &&
    expenseAnalysis.monthOverMonthPct >= thresholds.expenseSpikeThresholdPct
  ) {
    const level: RiskLevel =
      expenseAnalysis.monthOverMonthPct >= thresholds.expenseSpikeThresholdPct * 2
        ? "high"
        : "medium";
    risks.push({
      alertKey: "increasing_operating_expenses",
      title: `Operating expenses increased by ${expenseAnalysis.monthOverMonthPct}% this month`,
      description: `Current month expenses reached ${formatMoney(expenseAnalysis.currentMonthTotalMinor, currency)} vs ${formatMoney(expenseAnalysis.previousMonthTotalMinor, currency)} last month.`,
      level,
      category: "Expense Control",
      supportingData: {
        currentMonthMinor: expenseAnalysis.currentMonthTotalMinor,
        previousMonthMinor: expenseAnalysis.previousMonthTotalMinor,
        changePct: expenseAnalysis.monthOverMonthPct,
      },
      recommendedAction:
        "Audit top-growing expense categories and review discretionary spend approvals.",
    });
  }

  for (const cat of expenseAnalysis.categoryComparisons.slice(0, 3)) {
    if (cat.isUnusualSpike && cat.changePct !== null) {
      risks.push({
        alertKey: `category_spike_${cat.category.toLowerCase().replace(/\s+/g, "_")}`,
        title: `${cat.category} spending surged ${cat.changePct}% MoM`,
        description: `${cat.category} spend is ${formatMoney(cat.currentMonthMinor, currency)} this month compared with ${formatMoney(cat.previousMonthMinor, currency)} last month.`,
        level: cat.changePct >= 35 ? "high" : "medium",
        category: "Unusual Spending",
        supportingData: {
          category: cat.category,
          currentMonthMinor: cat.currentMonthMinor,
          previousMonthMinor: cat.previousMonthMinor,
          changePct: cat.changePct,
        },
        recommendedAction: `Verify ROI and vendor invoices for ${cat.category} before committing next cycle budget.`,
      });
    }
  }

  // 3. Declining revenue check (current month vs previous month)
  const curStart = startOfMonth(referenceDate);
  const curEnd = endOfMonth(referenceDate);
  const prevRef = subMonths(referenceDate, 1);
  const prevStart = startOfMonth(prevRef);
  const prevEnd = endOfMonth(prevRef);

  const curTotals = calculatePeriodTotals(
    transactions.filter((t) => {
      const d = new Date(t.date);
      return d >= curStart && d <= curEnd;
    })
  );
  const prevTotals = calculatePeriodTotals(
    transactions.filter((t) => {
      const d = new Date(t.date);
      return d >= prevStart && d <= prevEnd;
    })
  );

  const revChangePct = computePctChange(
    curTotals.totalRevenueMinor,
    prevTotals.totalRevenueMinor
  );
  if (
    revChangePct !== null &&
    revChangePct <= -thresholds.revenueDropThresholdPct &&
    prevTotals.totalRevenueMinor > 0
  ) {
    risks.push({
      alertKey: "declining_revenue",
      title: `Revenue declined ${Math.abs(revChangePct)}% compared to last month`,
      description: `Monthly revenue stands at ${formatMoney(curTotals.totalRevenueMinor, currency)} vs ${formatMoney(prevTotals.totalRevenueMinor, currency)} last month.`,
      level: Math.abs(revChangePct) >= 30 ? "high" : "medium",
      category: "Revenue",
      supportingData: {
        currentRevenueMinor: curTotals.totalRevenueMinor,
        previousRevenueMinor: prevTotals.totalRevenueMinor,
        changePct: revChangePct,
      },
      recommendedAction:
        "Review customer renewals, invoice pipeline, and top product conversion rates.",
    });
  }

  // 4. Overdue customer invoices
  const overdueInvoices = invoices.filter(
    (inv) =>
      inv.outstandingMinor > 0 &&
      inv.status !== "paid" &&
      inv.status !== "cancelled" &&
      inv.status !== "draft" &&
      (inv.status === "overdue" || new Date(inv.dueDate) < referenceDate)
  );

  if (overdueInvoices.length > 0) {
    const overdueTotal = overdueInvoices.reduce(
      (sum, inv) => sum + inv.outstandingMinor,
      0
    );
    risks.push({
      alertKey: "overdue_invoices",
      title: `${overdueInvoices.length} customer invoice${overdueInvoices.length === 1 ? " is" : "s are"} overdue`,
      description: `Total overdue receivables of ${formatMoney(overdueTotal, currency)} across ${overdueInvoices.map((i) => i.invoiceNumber).join(", ")}.`,
      level: overdueInvoices.length >= 2 || overdueTotal > thresholds.lowCashThresholdMinor * 0.5 ? "high" : "medium",
      category: "Receivables",
      supportingData: {
        count: overdueInvoices.length,
        overdueTotalMinor: overdueTotal,
        invoiceNumbers: overdueInvoices.map((i) => i.invoiceNumber),
      },
      recommendedAction:
        "Send payment reminders immediately and offer UPI/instant transfer links to close overdue balances.",
    });
  }

  // 5. Excessive recurring fixed commitments (>75% of current monthly revenue)
  const monthlyRecurringOutflow = recurring
    .filter((r) => r.isActive && r.type === "expense")
    .reduce((sum, r) => {
      if (r.frequency === "weekly") return sum + r.amountMinor * 4;
      if (r.frequency === "quarterly") return sum + Math.round(r.amountMinor / 3);
      if (r.frequency === "yearly") return sum + Math.round(r.amountMinor / 12);
      return sum + r.amountMinor;
    }, 0);

  const revenueBaseline =
    prevTotals.totalRevenueMinor > 0
      ? prevTotals.totalRevenueMinor
      : curTotals.totalRevenueMinor;

  if (revenueBaseline > 0 && monthlyRecurringOutflow > revenueBaseline * 0.7) {
    const pct = Math.round((monthlyRecurringOutflow / revenueBaseline) * 100);
    risks.push({
      alertKey: "excessive_recurring_costs",
      title: `Recurring commitments consume ${pct}% of monthly revenue`,
      description: `Scheduled monthly recurring expenses total ${formatMoney(monthlyRecurringOutflow, currency)} against ${formatMoney(revenueBaseline, currency)} baseline revenue.`,
      level: pct >= 90 ? "high" : "medium",
      category: "Cost Structure",
      supportingData: {
        monthlyRecurringOutflowMinor: monthlyRecurringOutflow,
        revenueBaselineMinor: revenueBaseline,
        ratioPct: pct,
      },
      recommendedAction:
        "Renegotiate fixed software/vendor contracts or shift variable expenses to usage-based tiers.",
    });
  }

  // 6. Projected future cash shortage (30-day forecast)
  const forecast30 = generateCashFlowForecast({
    initialCashMinor,
    transactions,
    recurring,
    openInvoices: invoices,
    horizonDays: 30,
    lowCashThresholdMinor: thresholds.lowCashThresholdMinor,
    currency,
    referenceDate,
  });

  if (forecast30.shortfallDetected && forecast30.shortfallDate) {
    risks.push({
      alertKey: "projected_cash_shortage",
      title: "Projected cash balance may become negative within 30 days",
      description: `Cash flow forecast indicates a potential shortfall of ${formatMoney(forecast30.shortfallAmountMinor ?? 0, currency)} starting around ${forecast30.shortfallDate}.`,
      level: "high",
      category: "Cash Forecast",
      supportingData: {
        shortfallDate: forecast30.shortfallDate,
        shortfallAmountMinor: forecast30.shortfallAmountMinor,
        projectedClosingMinor: forecast30.projectedClosingMinor,
      },
      recommendedAction:
        "Prioritize collecting open receivables and arrange short-term working capital buffer before the shortfall date.",
    });
  } else if (forecast30.belowThresholdMessage) {
    risks.push({
      alertKey: "projected_low_cash_warning",
      title: "Projected cash dip below safety threshold",
      description: forecast30.belowThresholdMessage,
      level: "medium",
      category: "Cash Forecast",
      supportingData: {
        belowThresholdDate: forecast30.belowThresholdDate,
        projectedClosingMinor: forecast30.projectedClosingMinor,
      },
      recommendedAction:
        "Monitor upcoming payroll/rent outflows and schedule customer follow-ups ahead of the dip.",
    });
  }

  return risks;
}
