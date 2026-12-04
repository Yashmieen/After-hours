import { formatMoney } from "@/lib/utils/money";
import type { PricingMetrics } from "@/services/pricing-recommendation.service";
import type { ExpenseAnalysisResult } from "@/services/expense-analysis.service";
import type { CashFlowForecastResult } from "@/services/cash-flow-forecast.service";
import type { DetectedRiskCondition } from "@/services/risk-detection.service";

export interface GeneratedRecommendation {
  recKey: string;
  title: string;
  description: string;
  impact: string;
  category: string;
  priority: "low" | "medium" | "high";
}

export function generateBusinessRecommendations(params: {
  currency: string;
  expenseAnalysis: ExpenseAnalysisResult;
  forecast30: CashFlowForecastResult;
  pricingList: PricingMetrics[];
  risks: DetectedRiskCondition[];
  overdueReceivablesMinor: number;
  overdueCount: number;
}): GeneratedRecommendation[] {
  const {
    currency,
    expenseAnalysis,
    forecast30,
    pricingList,
    overdueReceivablesMinor,
    overdueCount,
  } = params;

  const recs: GeneratedRecommendation[] = [];

  if (overdueCount > 0 && overdueReceivablesMinor > 0) {
    recs.push({
      recKey: "collect_overdue_invoices",
      title: `Collect ${formatMoney(overdueReceivablesMinor, currency)} in overdue receivables`,
      description: `You have ${overdueCount} overdue customer invoice(s). Sending immediate payment links can recover cash without raising debt.`,
      impact: `+${formatMoney(overdueReceivablesMinor, currency)} potential cash inflow`,
      category: "Receivables",
      priority: "high",
    });
  }

  const spiked = expenseAnalysis.categoryComparisons.find((c) => c.isUnusualSpike);
  if (spiked && spiked.changePct !== null) {
    const excessMinor = Math.max(
      0,
      spiked.currentMonthMinor - spiked.previousMonthMinor
    );
    recs.push({
      recKey: `optimize_${spiked.category.toLowerCase().replace(/\s+/g, "_")}_spend`,
      title: `Review ${spiked.category} increase (+${spiked.changePct}% MoM)`,
      description: `${spiked.category} grew from ${formatMoney(spiked.previousMonthMinor, currency)} to ${formatMoney(spiked.currentMonthMinor, currency)}. Reallocating or capping this growth restores operating margin.`,
      impact: `Up to ${formatMoney(excessMinor, currency)}/mo savings potential`,
      category: "Expenses",
      priority: "high",
    });
  }

  const lowMarginProduct = pricingList.find(
    (p) =>
      p.hasValidCostData &&
      p.grossMarginPct < 28 &&
      p.recommendedPriceMinor !== null &&
      (p.estimatedAdditionalMonthlyProfitMinor ?? 0) > 0
  );
  if (lowMarginProduct && lowMarginProduct.recommendedPriceMinor) {
    recs.push({
      recKey: `reprice_${lowMarginProduct.sku.toLowerCase()}`,
      title: `Reprice ${lowMarginProduct.name} (${lowMarginProduct.grossMarginPct}% margin)`,
      description: `Increasing selling price from ${formatMoney(lowMarginProduct.sellingPriceMinor, currency)} to ${formatMoney(lowMarginProduct.recommendedPriceMinor, currency)} lifts gross margin to ${lowMarginProduct.recommendedMarginPct}%.`,
      impact: `+${formatMoney(lowMarginProduct.estimatedAdditionalMonthlyProfitMinor ?? 0, currency)}/mo est. profit`,
      category: "Pricing",
      priority: "medium",
    });
  }

  if (forecast30.belowThresholdMessage) {
    recs.push({
      recKey: "cash_buffer_action",
      title: "Strengthen 30-day cash buffer",
      description: forecast30.belowThresholdMessage,
      impact: "Prevents liquidity squeeze during payroll/rent cycles",
      category: "Cash Flow",
      priority: "high",
    });
  }

  if (recs.length === 0) {
    recs.push({
      recKey: "maintain_margin_discipline",
      title: "Maintain current working capital discipline",
      description:
        "Operating margins and receivables look balanced. Run a What-If growth scenario before adding fixed headcount.",
      impact: "Protects cash runway while scaling",
      category: "Strategy",
      priority: "low",
    });
  }

  return recs;
}
