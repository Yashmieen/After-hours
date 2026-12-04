import { startOfMonth, endOfMonth, subMonths } from "date-fns";
import { computePctChange, safeMarginPct } from "@/lib/utils/money";
import type { LedgerTransactionInput } from "@/services/financial-calculation.service";

export interface CategoryMonthlyComparison {
  category: string;
  currentMonthMinor: number;
  previousMonthMinor: number;
  changePct: number | null;
  sharePct: number;
  isUnusualSpike: boolean;
}

export interface UnusualExpenseItem {
  description: string;
  category: string;
  amountMinor: number;
  categoryAverageMinor: number;
  deviationMultiplier: number;
  date: string;
}

export interface ExpenseAnalysisResult {
  currentMonthTotalMinor: number;
  previousMonthTotalMinor: number;
  monthOverMonthPct: number | null;
  categoryComparisons: CategoryMonthlyComparison[];
  unusualExpenses: UnusualExpenseItem[];
  narrativeInsights: string[];
}

export function analyzeExpenses(
  allTransactions: LedgerTransactionInput[],
  spikeThresholdPct = 15,
  referenceDate = new Date()
): ExpenseAnalysisResult {
  const curStart = startOfMonth(referenceDate);
  const curEnd = endOfMonth(referenceDate);
  const prevRef = subMonths(referenceDate, 1);
  const prevStart = startOfMonth(prevRef);
  const prevEnd = endOfMonth(prevRef);

  const expenses = allTransactions.filter((t) => t.type === "expense");

  const curMap = new Map<string, number>();
  const prevMap = new Map<string, number>();
  const historicalAmountsByCategory = new Map<string, number[]>();

  let currentMonthTotalMinor = 0;
  let previousMonthTotalMinor = 0;

  for (const tx of expenses) {
    const d = new Date(tx.date);
    const amt = Math.round(tx.amountMinor);
    if (amt <= 0) continue;

    const arr = historicalAmountsByCategory.get(tx.category) ?? [];
    arr.push(amt);
    historicalAmountsByCategory.set(tx.category, arr);

    if (d >= curStart && d <= curEnd) {
      currentMonthTotalMinor += amt;
      curMap.set(tx.category, (curMap.get(tx.category) ?? 0) + amt);
    } else if (d >= prevStart && d <= prevEnd) {
      previousMonthTotalMinor += amt;
      prevMap.set(tx.category, (prevMap.get(tx.category) ?? 0) + amt);
    }
  }

  const allCategories = new Set([...curMap.keys(), ...prevMap.keys()]);
  const categoryComparisons: CategoryMonthlyComparison[] = Array.from(
    allCategories
  )
    .map((category) => {
      const currentMonthMinor = curMap.get(category) ?? 0;
      const previousMonthMinor = prevMap.get(category) ?? 0;
      const changePct = computePctChange(currentMonthMinor, previousMonthMinor);
      const isUnusualSpike =
        changePct !== null &&
        changePct >= spikeThresholdPct &&
        currentMonthMinor > 0;

      return {
        category,
        currentMonthMinor,
        previousMonthMinor,
        changePct,
        sharePct: safeMarginPct(currentMonthMinor, currentMonthTotalMinor),
        isUnusualSpike,
      };
    })
    .sort((a, b) => b.currentMonthMinor - a.currentMonthMinor);

  // Detect individual transactions significantly above category average (> 1.6x with >= 2 samples)
  const unusualExpenses: UnusualExpenseItem[] = [];
  for (const tx of expenses) {
    const d = new Date(tx.date);
    if (d < curStart || d > curEnd) continue;

    const history = historicalAmountsByCategory.get(tx.category) ?? [];
    if (history.length < 2) continue;

    const avg = Math.round(
      history.reduce((acc, v) => acc + v, 0) / history.length
    );
    if (avg > 0 && tx.amountMinor >= avg * 1.55) {
      unusualExpenses.push({
        description: tx.description,
        category: tx.category,
        amountMinor: tx.amountMinor,
        categoryAverageMinor: avg,
        deviationMultiplier: Math.round((tx.amountMinor / avg) * 10) / 10,
        date: d.toISOString(),
      });
    }
  }

  const narrativeInsights: string[] = [];
  const mom = computePctChange(currentMonthTotalMinor, previousMonthTotalMinor);
  if (mom !== null) {
    if (mom > 0) {
      narrativeInsights.push(
        `Total expenses increased ${mom}% compared with last month.`
      );
    } else if (mom < 0) {
      narrativeInsights.push(
        `Total expenses decreased ${Math.abs(mom)}% compared with last month.`
      );
    } else {
      narrativeInsights.push("Total expenses matched last month.");
    }
  }

  for (const cat of categoryComparisons) {
    if (cat.isUnusualSpike && cat.changePct !== null) {
      narrativeInsights.push(
        `${cat.category} spending increased ${cat.changePct}% compared with the previous month.`
      );
    }
  }

  if (categoryComparisons.length > 0 && currentMonthTotalMinor > 0) {
    const top = categoryComparisons[0];
    narrativeInsights.push(
      `${top.category} is your largest expense driver at ${top.sharePct}% of current month spending.`
    );
  }

  return {
    currentMonthTotalMinor,
    previousMonthTotalMinor,
    monthOverMonthPct: mom,
    categoryComparisons,
    unusualExpenses,
    narrativeInsights,
  };
}
