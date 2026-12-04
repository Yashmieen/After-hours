import { subDays } from "date-fns";
import {
  calculateClosingCash,
  calculateOutstandingReceivables,
  calculatePeriodTotals,
  type InvoiceReceivableInput,
  type LedgerTransactionInput,
} from "@/services/financial-calculation.service";
import { analyzeExpenses } from "@/services/expense-analysis.service";

export interface HealthComponentScore {
  name: string;
  key: string;
  score: number;
  maxScore: number;
  status: "strong" | "fair" | "weak";
  reason: string;
}

export interface FinancialHealthResult {
  hasEnoughData: boolean;
  overallScore: number | null;
  statusLabel: string;
  components: HealthComponentScore[];
  recommendations: string[];
  disclaimer: string;
}

export function calculateFinancialHealthScore(params: {
  initialCashMinor: number;
  transactions: LedgerTransactionInput[];
  invoices: InvoiceReceivableInput[];
  lowCashThresholdMinor?: number;
  referenceDate?: Date;
}): FinancialHealthResult {
  const {
    initialCashMinor,
    transactions,
    invoices,
    lowCashThresholdMinor = 2000000,
    referenceDate = new Date(),
  } = params;

  const disclaimer =
    "Internal decision-support indicator derived from your recorded transactions, cash balance, and receivables — not a formal credit rating.";

  // Guard: require at least 5 transactions spanning income and expenses
  const hasIncome = transactions.some((t) => t.type === "income");
  const hasExpense = transactions.some((t) => t.type === "expense");

  if (transactions.length < 5 || !hasIncome || !hasExpense) {
    return {
      hasEnoughData: false,
      overallScore: null,
      statusLabel: "Not enough data",
      components: [],
      recommendations: [
        "Record at least 5 income and expense transactions to generate a reliable Financial Health Score.",
      ],
      disclaimer,
    };
  }

  const last60 = transactions.filter(
    (t) => new Date(t.date) >= subDays(referenceDate, 60)
  );
  const activeSet = last60.length >= 4 ? last60 : transactions;
  const totals = calculatePeriodTotals(activeSet);
  const cash = calculateClosingCash(initialCashMinor, transactions);
  const receivables = calculateOutstandingReceivables(invoices, referenceDate);
  const expenseAnalysis = analyzeExpenses(transactions, 15, referenceDate);

  // 1. Profitability (0..25)
  let profitabilityScore = 0;
  if (totals.profitMarginPct >= 25) profitabilityScore = 25;
  else if (totals.profitMarginPct >= 15) profitabilityScore = 21;
  else if (totals.profitMarginPct >= 8) profitabilityScore = 16;
  else if (totals.profitMarginPct > 0) profitabilityScore = 10;
  else profitabilityScore = 4;

  // 2. Liquidity / Cash Runway (0..25)
  const monthlyBurnMinor = Math.max(1, Math.round(totals.totalExpensesMinor / 2));
  const runwayMonths = cash.closingCashMinor / monthlyBurnMinor;
  let liquidityScore = 0;
  if (cash.closingCashMinor <= 0) liquidityScore = 2;
  else if (runwayMonths >= 3 && cash.closingCashMinor >= lowCashThresholdMinor)
    liquidityScore = 25;
  else if (runwayMonths >= 1.5 && cash.closingCashMinor >= lowCashThresholdMinor)
    liquidityScore = 20;
  else if (cash.closingCashMinor >= lowCashThresholdMinor) liquidityScore = 15;
  else liquidityScore = 8;

  // 3. Expense Control (0..20)
  let expenseScore = 16;
  if (expenseAnalysis.monthOverMonthPct !== null) {
    if (expenseAnalysis.monthOverMonthPct <= 0) expenseScore = 20;
    else if (expenseAnalysis.monthOverMonthPct <= 10) expenseScore = 16;
    else if (expenseAnalysis.monthOverMonthPct <= 25) expenseScore = 11;
    else expenseScore = 6;
  }

  // 4. Revenue Consistency (0..15)
  const incomeCount = activeSet.filter((t) => t.type === "income").length;
  let consistencyScore = 8;
  if (incomeCount >= 6) consistencyScore = 15;
  else if (incomeCount >= 3) consistencyScore = 12;

  // 5. Receivables Health (0..15)
  let receivablesScore = 15;
  if (receivables.totalReceivablesMinor > 0) {
    const overdueRatio =
      receivables.overdueReceivablesMinor / receivables.totalReceivablesMinor;
    if (overdueRatio === 0) receivablesScore = 15;
    else if (overdueRatio < 0.25) receivablesScore = 11;
    else if (overdueRatio < 0.5) receivablesScore = 7;
    else receivablesScore = 3;
  }

  const components: HealthComponentScore[] = [
    {
      name: "Profitability",
      key: "profitability",
      score: profitabilityScore,
      maxScore: 25,
      status: profitabilityScore >= 18 ? "strong" : profitabilityScore >= 12 ? "fair" : "weak",
      reason: `Net profit margin is ${totals.profitMarginPct}% over the evaluated period.`,
    },
    {
      name: "Liquidity & Cash Buffer",
      key: "liquidity",
      score: liquidityScore,
      maxScore: 25,
      status: liquidityScore >= 18 ? "strong" : liquidityScore >= 12 ? "fair" : "weak",
      reason: `Estimated cash runway is ${Math.max(0, Math.round(runwayMonths * 10) / 10)} months at current burn.`,
    },
    {
      name: "Expense Control",
      key: "expense_control",
      score: expenseScore,
      maxScore: 20,
      status: expenseScore >= 15 ? "strong" : expenseScore >= 10 ? "fair" : "weak",
      reason:
        expenseAnalysis.monthOverMonthPct !== null
          ? `Month-over-month expenses changed by ${expenseAnalysis.monthOverMonthPct}%.`
          : "Insufficient prior-month baseline for MoM expense comparison.",
    },
    {
      name: "Revenue Consistency",
      key: "revenue_consistency",
      score: consistencyScore,
      maxScore: 15,
      status: consistencyScore >= 12 ? "strong" : consistencyScore >= 9 ? "fair" : "weak",
      reason: `${incomeCount} recorded revenue inflows across the recent operating window.`,
    },
    {
      name: "Receivables Health",
      key: "receivables",
      score: receivablesScore,
      maxScore: 15,
      status: receivablesScore >= 12 ? "strong" : receivablesScore >= 7 ? "fair" : "weak",
      reason:
        receivables.overdueCount > 0
          ? `${receivables.overdueCount} overdue invoice(s) impacting collection velocity.`
          : "No overdue invoices currently outstanding.",
    },
  ];

  const overallScore = components.reduce((s, c) => s + c.score, 0);
  const statusLabel =
    overallScore >= 80
      ? "Healthy"
      : overallScore >= 60
      ? "Stable"
      : overallScore >= 40
      ? "Watch"
      : "At Risk";

  const recommendations: string[] = [];
  if (profitabilityScore < 18) {
    recommendations.push(
      "Improve net margin by reviewing low-margin SKUs in the AI Pricing Advisor."
    );
  }
  if (liquidityScore < 18) {
    recommendations.push(
      "Build a 2–3 month operating cash reserve before taking on new fixed commitments."
    );
  }
  if (expenseScore < 15) {
    recommendations.push(
      "Investigate categories showing double-digit monthly spend growth."
    );
  }
  if (receivablesScore < 12) {
    recommendations.push(
      "Follow up on overdue invoices immediately to convert receivables into operating cash."
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Maintain current margin discipline and monitor 30-day cash forecasts weekly."
    );
  }

  return {
    hasEnoughData: true,
    overallScore,
    statusLabel,
    components,
    recommendations,
    disclaimer,
  };
}
