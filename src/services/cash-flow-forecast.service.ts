import { addDays, format, startOfDay, differenceInCalendarDays } from "date-fns";
import {
  calculateClosingCash,
  type LedgerTransactionInput,
} from "@/services/financial-calculation.service";
import { formatMoney } from "@/lib/utils/money";

export interface RecurringScheduleInput {
  type: "income" | "expense";
  amountMinor: number;
  category: string;
  description: string;
  frequency: "weekly" | "monthly" | "quarterly" | "yearly";
  nextRunDate: Date | string;
  isActive: boolean;
}

export interface ScheduledInvoiceInflow {
  invoiceNumber: string;
  dueDate: Date | string;
  outstandingMinor: number;
  status: string;
}

export interface ForecastPoint {
  date: string;
  label: string;
  actualCashMinor?: number;
  projectedCashMinor: number;
  expectedInflowMinor: number;
  expectedOutflowMinor: number;
  isProjected: boolean;
}

export interface CashFlowForecastResult {
  horizonDays: 7 | 30;
  openingCashMinor: number;
  projectedClosingMinor: number;
  totalExpectedInflowMinor: number;
  totalExpectedOutflowMinor: number;
  netProjectedChangeMinor: number;
  shortfallDetected: boolean;
  shortfallDate?: string;
  shortfallAmountMinor?: number;
  belowThresholdDate?: string;
  belowThresholdMessage?: string;
  sufficientHistory: boolean;
  confidenceLevel: "low" | "moderate" | "good";
  confidenceNote: string;
  upcomingInflows: Array<{ date: string; description: string; amountMinor: number; source: string }>;
  upcomingOutflows: Array<{ date: string; description: string; amountMinor: number; source: string }>;
  points: ForecastPoint[];
}

function advanceDateByFreq(
  d: Date,
  frequency: "weekly" | "monthly" | "quarterly" | "yearly"
): Date {
  const next = new Date(d);
  switch (frequency) {
    case "weekly":
      next.setDate(next.getDate() + 7);
      break;
    case "monthly":
      next.setMonth(next.getMonth() + 1);
      break;
    case "quarterly":
      next.setMonth(next.getMonth() + 3);
      break;
    case "yearly":
      next.setFullYear(next.getFullYear() + 1);
      break;
  }
  return startOfDay(next);
}

export function generateCashFlowForecast(params: {
  initialCashMinor: number;
  transactions: LedgerTransactionInput[];
  recurring: RecurringScheduleInput[];
  openInvoices: ScheduledInvoiceInflow[];
  horizonDays: 7 | 30;
  lowCashThresholdMinor?: number;
  currency?: string;
  referenceDate?: Date;
}): CashFlowForecastResult {
  const {
    initialCashMinor,
    transactions,
    recurring,
    openInvoices,
    horizonDays,
    lowCashThresholdMinor = 2000000,
    currency = "INR",
    referenceDate = new Date(),
  } = params;

  const today = startOfDay(referenceDate);
  const currentCash = calculateClosingCash(initialCashMinor, transactions, addDays(today, 1));
  const openingCashMinor = currentCash.closingCashMinor;

  // Analyze historical window (up to past 90 days)
  const historyStart = addDays(today, -90);
  const recentTx = transactions.filter((tx) => {
    const d = startOfDay(new Date(tx.date));
    return d >= historyStart && d <= today;
  });

  const uniqueActiveDays = new Set(
    recentTx.map((tx) => format(new Date(tx.date), "yyyy-MM-dd"))
  );

  let earliestDate = today;
  for (const tx of recentTx) {
    const d = startOfDay(new Date(tx.date));
    if (d < earliestDate) earliestDate = d;
  }

  const historySpanDays = Math.max(1, differenceInCalendarDays(today, earliestDate) + 1);
  const sufficientHistory = recentTx.length >= 6 && historySpanDays >= 14;

  // Day-of-week pattern multipliers when >= 28 days of data exist
  const hasWeeklyPattern = recentTx.length >= 14 && historySpanDays >= 28;
  const weekdayInflowTotals = new Array<number>(7).fill(0);
  const weekdayOutflowTotals = new Array<number>(7).fill(0);
  let totalHistInflow = 0;
  let totalHistOutflow = 0;

  for (const tx of recentTx) {
    const d = new Date(tx.date);
    const dow = d.getDay();
    if (tx.type === "income" || tx.type === "adjustment") {
      totalHistInflow += tx.amountMinor;
      weekdayInflowTotals[dow] += tx.amountMinor;
    } else if (tx.type === "expense" || tx.type === "refund") {
      totalHistOutflow += tx.amountMinor;
      weekdayOutflowTotals[dow] += tx.amountMinor;
    }
  }

  // Baseline daily unscheduled run-rate (scaled conservatively by 0.65 when recurring items exist so we don't double-count fixed schedules)
  const hasRecurring = recurring.some((r) => r.isActive);
  const runRateFactor = hasRecurring ? 0.55 : 1.0;
  const avgDailyInflowMinor = sufficientHistory
    ? Math.round((totalHistInflow / historySpanDays) * runRateFactor)
    : 0;
  const avgDailyOutflowMinor = sufficientHistory
    ? Math.round((totalHistOutflow / historySpanDays) * runRateFactor)
    : 0;

  // Map scheduled inflows & outflows across the forecast horizon
  const horizonEnd = addDays(today, horizonDays);
  const scheduledInflowsByDate = new Map<string, number>();
  const scheduledOutflowsByDate = new Map<string, number>();
  const upcomingInflows: CashFlowForecastResult["upcomingInflows"] = [];
  const upcomingOutflows: CashFlowForecastResult["upcomingOutflows"] = [];

  for (const rec of recurring) {
    if (!rec.isActive) continue;
    let cursor = startOfDay(new Date(rec.nextRunDate));
    let guard = 0;
    while (cursor <= horizonEnd && guard < 24) {
      guard += 1;
      if (cursor > today) {
        const key = format(cursor, "yyyy-MM-dd");
        if (rec.type === "income") {
          scheduledInflowsByDate.set(
            key,
            (scheduledInflowsByDate.get(key) ?? 0) + rec.amountMinor
          );
          upcomingInflows.push({
            date: key,
            description: rec.description,
            amountMinor: rec.amountMinor,
            source: "Recurring schedule",
          });
        } else {
          scheduledOutflowsByDate.set(
            key,
            (scheduledOutflowsByDate.get(key) ?? 0) + rec.amountMinor
          );
          upcomingOutflows.push({
            date: key,
            description: rec.description,
            amountMinor: rec.amountMinor,
            source: "Recurring schedule",
          });
        }
      }
      cursor = advanceDateByFreq(cursor, rec.frequency);
    }
  }

  for (const inv of openInvoices) {
    if (inv.outstandingMinor <= 0 || inv.status === "cancelled" || inv.status === "draft") {
      continue;
    }
    const due = startOfDay(new Date(inv.dueDate));
    if (due > today && due <= horizonEnd) {
      const key = format(due, "yyyy-MM-dd");
      // Apply 80% collection probability weighting to unpaid invoices in forecast
      const weightedMinor = Math.round(inv.outstandingMinor * 0.8);
      scheduledInflowsByDate.set(
        key,
        (scheduledInflowsByDate.get(key) ?? 0) + weightedMinor
      );
      upcomingInflows.push({
        date: key,
        description: `Invoice ${inv.invoiceNumber} due (80% weighted)`,
        amountMinor: weightedMinor,
        source: "Open invoice",
      });
    }
  }

  // Build points: last 7 actual days (context) + today + horizonDays projected days
  const points: ForecastPoint[] = [];
  for (let i = 6; i >= 1; i--) {
    const d = addDays(today, -i);
    const cashAtD = calculateClosingCash(initialCashMinor, transactions, addDays(d, 1));
    const dayTx = transactions.filter(
      (t) => format(new Date(t.date), "yyyy-MM-dd") === format(d, "yyyy-MM-dd")
    );
    const dayIn = dayTx
      .filter((t) => t.type === "income" || t.type === "adjustment")
      .reduce((s, t) => s + t.amountMinor, 0);
    const dayOut = dayTx
      .filter((t) => t.type === "expense" || t.type === "refund")
      .reduce((s, t) => s + t.amountMinor, 0);

    points.push({
      date: format(d, "yyyy-MM-dd"),
      label: format(d, "dd MMM"),
      actualCashMinor: cashAtD.closingCashMinor,
      projectedCashMinor: cashAtD.closingCashMinor,
      expectedInflowMinor: dayIn,
      expectedOutflowMinor: dayOut,
      isProjected: false,
    });
  }

  // Today anchor point
  points.push({
    date: format(today, "yyyy-MM-dd"),
    label: "Today",
    actualCashMinor: openingCashMinor,
    projectedCashMinor: openingCashMinor,
    expectedInflowMinor: 0,
    expectedOutflowMinor: 0,
    isProjected: false,
  });

  let runningCash = openingCashMinor;
  let totalExpectedInflowMinor = 0;
  let totalExpectedOutflowMinor = 0;
  let shortfallDetected = false;
  let shortfallDate: string | undefined;
  let shortfallAmountMinor: number | undefined;
  let belowThresholdDate: string | undefined;
  let belowThresholdMessage: string | undefined;

  for (let dayOffset = 1; dayOffset <= horizonDays; dayOffset++) {
    const d = addDays(today, dayOffset);
    const key = format(d, "yyyy-MM-dd");
    const dow = d.getDay();

    let baseInflow = avgDailyInflowMinor;
    let baseOutflow = avgDailyOutflowMinor;

    if (hasWeeklyPattern && totalHistInflow > 0) {
      const dowShare = weekdayInflowTotals[dow] / totalHistInflow;
      baseInflow = Math.round(avgDailyInflowMinor * dowShare * 7);
    }
    if (hasWeeklyPattern && totalHistOutflow > 0) {
      const dowShare = weekdayOutflowTotals[dow] / totalHistOutflow;
      baseOutflow = Math.round(avgDailyOutflowMinor * dowShare * 7);
    }

    const expectedInflowMinor = baseInflow + (scheduledInflowsByDate.get(key) ?? 0);
    const expectedOutflowMinor = baseOutflow + (scheduledOutflowsByDate.get(key) ?? 0);

    runningCash = runningCash + expectedInflowMinor - expectedOutflowMinor;
    totalExpectedInflowMinor += expectedInflowMinor;
    totalExpectedOutflowMinor += expectedOutflowMinor;

    if (runningCash < 0 && !shortfallDetected) {
      shortfallDetected = true;
      shortfallDate = key;
      shortfallAmountMinor = Math.abs(runningCash);
    }

    if (runningCash < lowCashThresholdMinor && !belowThresholdDate) {
      belowThresholdDate = key;
      belowThresholdMessage = `Your projected cash balance may fall below ${formatMoney(
        lowCashThresholdMinor,
        currency,
        { showZeroDecimals: false }
      )} in ${dayOffset} day${dayOffset === 1 ? "" : "s"} (${format(d, "dd MMM")}).`;
    }

    points.push({
      date: key,
      label: format(d, "dd MMM"),
      projectedCashMinor: runningCash,
      expectedInflowMinor,
      expectedOutflowMinor,
      isProjected: true,
    });
  }

  let confidenceLevel: "low" | "moderate" | "good" = "low";
  let confidenceNote = "";

  if (!sufficientHistory && !hasRecurring) {
    confidenceLevel = "low";
    confidenceNote = `Insufficient historical data (${recentTx.length} transactions across ${uniqueActiveDays.size} active days). Add at least 2 weeks of income/expense records or recurring schedules for reliable trend projections.`;
  } else if (!sufficientHistory && hasRecurring) {
    confidenceLevel = "moderate";
    confidenceNote = `Limited historical transaction volume (${recentTx.length} records); projection primarily reflects your active recurring schedules and open invoices.`;
  } else if (hasWeeklyPattern) {
    confidenceLevel = "good";
    confidenceNote = `Deterministic projection combining ${historySpanDays}-day historical run-rate, day-of-week cash patterns, ${recurring.filter((r) => r.isActive).length} active recurring items, and open invoices (80% weighted). Unexpected one-off events are not modeled.`;
  } else {
    confidenceLevel = "moderate";
    confidenceNote = `Based on ${historySpanDays}-day historical averages plus scheduled inflows/outflows. Longer transaction history (28+ days) improves day-of-week precision.`;
  }

  upcomingInflows.sort((a, b) => a.date.localeCompare(b.date));
  upcomingOutflows.sort((a, b) => a.date.localeCompare(b.date));

  return {
    horizonDays,
    openingCashMinor,
    projectedClosingMinor: runningCash,
    totalExpectedInflowMinor,
    totalExpectedOutflowMinor,
    netProjectedChangeMinor: totalExpectedInflowMinor - totalExpectedOutflowMinor,
    shortfallDetected,
    shortfallDate,
    shortfallAmountMinor,
    belowThresholdDate,
    belowThresholdMessage,
    sufficientHistory: sufficientHistory || hasRecurring,
    confidenceLevel,
    confidenceNote,
    upcomingInflows,
    upcomingOutflows,
    points,
  };
}
