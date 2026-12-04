import { subDays } from "date-fns";
import {
  calculateClosingCash,
  calculatePeriodTotals,
  type LedgerTransactionInput,
} from "@/services/financial-calculation.service";
import { safeMarginPct } from "@/lib/utils/money";

export interface WhatIfScenarioInput {
  salesChangePct: number;
  expensesChangePct: number;
  priceChangePct: number;
  newHiresCount: number;
  avgMonthlySalaryMinor: number;
  rentChangePct: number;
  marketingChangePct: number;
  horizonMonths: number;
}

export interface WhatIfSimulationResult {
  isHypothetical: true;
  disclaimer: string;
  baselinePeriodLabel: string;
  horizonMonths: number;
  current: {
    monthlyRevenueMinor: number;
    monthlyExpensesMinor: number;
    monthlyProfitMinor: number;
    profitMarginPct: number;
    cashMinor: number;
  };
  simulated: {
    monthlyRevenueMinor: number;
    monthlyExpensesMinor: number;
    monthlyProfitMinor: number;
    profitMarginPct: number;
    projectedCashMinor: number;
  };
  deltas: {
    monthlyRevenueDeltaMinor: number;
    monthlyExpensesDeltaMinor: number;
    monthlyProfitDeltaMinor: number;
    projectedCashDeltaMinor: number;
  };
  monthlyComparisonSeries: Array<{
    month: string;
    currentCashMinor: number;
    simulatedCashMinor: number;
    currentProfitMinor: number;
    simulatedProfitMinor: number;
  }>;
}

export function runWhatIfSimulation(params: {
  initialCashMinor: number;
  transactions: LedgerTransactionInput[];
  input: WhatIfScenarioInput;
  referenceDate?: Date;
}): WhatIfSimulationResult {
  const {
    initialCashMinor,
    transactions,
    input,
    referenceDate = new Date(),
  } = params;

  // Compute monthly baseline from last 30 days (or average across available days)
  const last30 = transactions.filter(
    (t) => new Date(t.date) >= subDays(referenceDate, 30)
  );
  const baselineTx = last30.length > 0 ? last30 : transactions;
  const totals = calculatePeriodTotals(baselineTx);
  const cash = calculateClosingCash(initialCashMinor, transactions);

  // Separate Rent & Marketing baseline for targeted scenario levers
  const rentBaseline = baselineTx
    .filter((t) => t.type === "expense" && t.category === "Rent")
    .reduce((s, t) => s + t.amountMinor, 0);
  const marketingBaseline = baselineTx
    .filter((t) => t.type === "expense" && t.category === "Marketing")
    .reduce((s, t) => s + t.amountMinor, 0);
  const otherExpensesBaseline = Math.max(
    0,
    totals.totalExpensesMinor - rentBaseline - marketingBaseline
  );

  // Revenue simulation: volume change * price change
  const salesFactor = 1 + input.salesChangePct / 100;
  const priceFactor = 1 + input.priceChangePct / 100;
  const simulatedMonthlyRevenueMinor = Math.max(
    0,
    Math.round(totals.totalRevenueMinor * salesFactor * priceFactor)
  );

  // Expense simulation
  const generalExpFactor = 1 + input.expensesChangePct / 100;
  const rentSimulated = Math.round(
    rentBaseline * generalExpFactor * (1 + input.rentChangePct / 100)
  );
  const marketingSimulated = Math.round(
    marketingBaseline * generalExpFactor * (1 + input.marketingChangePct / 100)
  );
  const otherSimulated = Math.round(otherExpensesBaseline * generalExpFactor);
  const payrollAddition =
    Math.max(0, input.newHiresCount) * Math.max(0, input.avgMonthlySalaryMinor);

  const simulatedMonthlyExpensesMinor = Math.max(
    0,
    rentSimulated + marketingSimulated + otherSimulated + payrollAddition
  );

  const currentMonthlyProfitMinor = totals.netProfitMinor;
  const simulatedMonthlyProfitMinor =
    simulatedMonthlyRevenueMinor - simulatedMonthlyExpensesMinor;

  const monthlyComparisonSeries: WhatIfSimulationResult["monthlyComparisonSeries"] = [];
  let currentCashCursor = cash.closingCashMinor;
  let simulatedCashCursor = cash.closingCashMinor;

  for (let m = 1; m <= input.horizonMonths; m++) {
    currentCashCursor += currentMonthlyProfitMinor;
    simulatedCashCursor += simulatedMonthlyProfitMinor;
    monthlyComparisonSeries.push({
      month: `Month ${m}`,
      currentCashMinor: currentCashCursor,
      simulatedCashMinor: simulatedCashCursor,
      currentProfitMinor: currentMonthlyProfitMinor,
      simulatedProfitMinor: simulatedMonthlyProfitMinor,
    });
  }

  return {
    isHypothetical: true,
    disclaimer:
      "Hypothetical simulation based on your trailing monthly baseline. Real ledger records are not modified.",
    baselinePeriodLabel: last30.length > 0 ? "Trailing 30 days" : "All recorded history",
    horizonMonths: input.horizonMonths,
    current: {
      monthlyRevenueMinor: totals.totalRevenueMinor,
      monthlyExpensesMinor: totals.totalExpensesMinor,
      monthlyProfitMinor: currentMonthlyProfitMinor,
      profitMarginPct: totals.profitMarginPct,
      cashMinor: cash.closingCashMinor,
    },
    simulated: {
      monthlyRevenueMinor: simulatedMonthlyRevenueMinor,
      monthlyExpensesMinor: simulatedMonthlyExpensesMinor,
      monthlyProfitMinor: simulatedMonthlyProfitMinor,
      profitMarginPct: safeMarginPct(
        simulatedMonthlyProfitMinor,
        simulatedMonthlyRevenueMinor
      ),
      projectedCashMinor: simulatedCashCursor,
    },
    deltas: {
      monthlyRevenueDeltaMinor:
        simulatedMonthlyRevenueMinor - totals.totalRevenueMinor,
      monthlyExpensesDeltaMinor:
        simulatedMonthlyExpensesMinor - totals.totalExpensesMinor,
      monthlyProfitDeltaMinor:
        simulatedMonthlyProfitMinor - currentMonthlyProfitMinor,
      projectedCashDeltaMinor: simulatedCashCursor - currentCashCursor,
    },
    monthlyComparisonSeries,
  };
}
