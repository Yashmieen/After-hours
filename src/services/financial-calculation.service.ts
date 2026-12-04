import {
  startOfDay,
  endOfDay,
  startOfWeek,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfYear,
  subDays,
  differenceInCalendarDays,
  format,
  startOfQuarter,
} from "date-fns";
import { computePctChange, safeMarginPct } from "@/lib/utils/money";
import type { TransactionType } from "@/models/Transaction";

export type DateRangePreset =
  | "today"
  | "this_week"
  | "this_month"
  | "last_month"
  | "last_3_months"
  | "this_year"
  | "custom";

export type TrendGranularity = "daily" | "weekly" | "monthly" | "quarterly";

export interface LedgerTransactionInput {
  _id?: unknown;
  type: TransactionType;
  amountMinor: number;
  category: string;
  description: string;
  date: Date | string;
  paymentMethod?: string;
  customerId?: unknown;
  productId?: unknown;
}

export interface InvoiceReceivableInput {
  status: string;
  totalMinor: number;
  paidMinor: number;
  dueDate: Date | string;
}

export interface DateWindow {
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  label: string;
}

export function resolveDateWindow(
  preset: DateRangePreset = "this_month",
  customStart?: string | null,
  customEnd?: string | null,
  referenceDate = new Date()
): DateWindow {
  const now = referenceDate;
  let start: Date;
  let end: Date = endOfDay(now);
  let label = "This month";

  switch (preset) {
    case "today": {
      start = startOfDay(now);
      end = endOfDay(now);
      label = "Today";
      break;
    }
    case "this_week": {
      start = startOfWeek(now, { weekStartsOn: 1 });
      end = endOfDay(now);
      label = "This week";
      break;
    }
    case "last_month": {
      const prev = subMonths(now, 1);
      start = startOfMonth(prev);
      end = endOfMonth(prev);
      label = "Last month";
      break;
    }
    case "last_3_months": {
      start = startOfDay(subDays(now, 89));
      end = endOfDay(now);
      label = "Last 3 months";
      break;
    }
    case "this_year": {
      start = startOfYear(now);
      end = endOfDay(now);
      label = "This year";
      break;
    }
    case "custom": {
      const parsedStart = customStart ? new Date(customStart) : startOfMonth(now);
      const parsedEnd = customEnd ? new Date(customEnd) : now;
      start = Number.isNaN(parsedStart.getTime())
        ? startOfMonth(now)
        : startOfDay(parsedStart);
      end = Number.isNaN(parsedEnd.getTime())
        ? endOfDay(now)
        : endOfDay(parsedEnd);
      if (start > end) {
        const tmp = start;
        start = startOfDay(end);
        end = endOfDay(tmp);
      }
      label = `${format(start, "dd MMM")} – ${format(end, "dd MMM yyyy")}`;
      break;
    }
    case "this_month":
    default: {
      start = startOfMonth(now);
      end = endOfDay(now);
      label = "This month";
      break;
    }
  }

  const spanDays = Math.max(1, differenceInCalendarDays(end, start) + 1);
  const prevEnd = endOfDay(subDays(start, 1));
  const prevStart = startOfDay(subDays(prevEnd, spanDays - 1));

  return { start, end, prevStart, prevEnd, label };
}

export interface PeriodTotals {
  totalRevenueMinor: number;
  grossRevenueMinor: number;
  refundsMinor: number;
  totalExpensesMinor: number;
  cogsMinor: number;
  grossProfitMinor: number;
  netProfitMinor: number;
  profitMarginPct: number;
  grossMarginPct: number;
  cashInflowsMinor: number;
  cashOutflowsMinor: number;
  netCashFlowMinor: number;
}

export const COGS_CATEGORIES = new Set(["Inventory", "Cost of Goods Sold"]);

export function calculatePeriodTotals(
  transactions: LedgerTransactionInput[]
): PeriodTotals {
  let grossRevenueMinor = 0;
  let refundsMinor = 0;
  let totalExpensesMinor = 0;
  let cogsMinor = 0;
  let cashInflowsMinor = 0;
  let cashOutflowsMinor = 0;

  for (const tx of transactions) {
    const amt = Math.round(tx.amountMinor);
    if (!Number.isFinite(amt) || amt <= 0) continue;

    switch (tx.type) {
      case "income":
        grossRevenueMinor += amt;
        cashInflowsMinor += amt;
        break;
      case "refund":
        refundsMinor += amt;
        cashOutflowsMinor += amt;
        break;
      case "expense":
        totalExpensesMinor += amt;
        cashOutflowsMinor += amt;
        if (COGS_CATEGORIES.has(tx.category)) {
          cogsMinor += amt;
        }
        break;
      case "adjustment":
        cashInflowsMinor += amt;
        break;
      case "transfer":
      default:
        // Internal transfers do not change aggregate business revenue, expenses, or net cash.
        break;
    }
  }

  const totalRevenueMinor = Math.max(0, grossRevenueMinor - refundsMinor);
  const grossProfitMinor = totalRevenueMinor - cogsMinor;
  const netProfitMinor = totalRevenueMinor - totalExpensesMinor;
  const netCashFlowMinor = cashInflowsMinor - cashOutflowsMinor;

  return {
    totalRevenueMinor,
    grossRevenueMinor,
    refundsMinor,
    totalExpensesMinor,
    cogsMinor,
    grossProfitMinor,
    netProfitMinor,
    profitMarginPct: safeMarginPct(netProfitMinor, totalRevenueMinor),
    grossMarginPct: safeMarginPct(grossProfitMinor, totalRevenueMinor),
    cashInflowsMinor,
    cashOutflowsMinor,
    netCashFlowMinor,
  };
}

/**
 * Computes current available cash balance from opening cash + all historical cash inflows - outflows.
 */
export function calculateClosingCash(
  initialCashMinor: number,
  allTransactions: LedgerTransactionInput[],
  upToDate?: Date
): {
  openingCashMinor: number;
  cashInflowsMinor: number;
  cashOutflowsMinor: number;
  closingCashMinor: number;
} {
  let cashInflowsMinor = 0;
  let cashOutflowsMinor = 0;

  for (const tx of allTransactions) {
    const txDate = new Date(tx.date);
    if (upToDate && txDate > upToDate) continue;
    const amt = Math.round(tx.amountMinor);
    if (!Number.isFinite(amt) || amt <= 0) continue;

    if (tx.type === "income" || tx.type === "adjustment") {
      cashInflowsMinor += amt;
    } else if (tx.type === "expense" || tx.type === "refund") {
      cashOutflowsMinor += amt;
    }
  }

  const openingCashMinor = Math.round(initialCashMinor);
  return {
    openingCashMinor,
    cashInflowsMinor,
    cashOutflowsMinor,
    closingCashMinor: openingCashMinor + cashInflowsMinor - cashOutflowsMinor,
  };
}

export function calculateOutstandingReceivables(
  invoices: InvoiceReceivableInput[],
  asOfDate = new Date()
): {
  totalReceivablesMinor: number;
  overdueReceivablesMinor: number;
  overdueCount: number;
  openInvoicesCount: number;
} {
  let totalReceivablesMinor = 0;
  let overdueReceivablesMinor = 0;
  let overdueCount = 0;
  let openInvoicesCount = 0;

  for (const inv of invoices) {
    if (inv.status === "paid" || inv.status === "cancelled" || inv.status === "draft") {
      continue;
    }
    const outstanding = Math.max(0, Math.round(inv.totalMinor) - Math.round(inv.paidMinor));
    if (outstanding <= 0) continue;

    openInvoicesCount += 1;
    totalReceivablesMinor += outstanding;

    const due = new Date(inv.dueDate);
    if (inv.status === "overdue" || due < startOfDay(asOfDate)) {
      overdueCount += 1;
      overdueReceivablesMinor += outstanding;
    }
  }

  return {
    totalReceivablesMinor,
    overdueReceivablesMinor,
    overdueCount,
    openInvoicesCount,
  };
}

export interface KpiComparisonResult {
  current: PeriodTotals;
  previous: PeriodTotals;
  availableCashMinor: number;
  previousCashMinor: number;
  outstandingReceivablesMinor: number;
  overdueReceivablesMinor: number;
  overdueCount: number;
  changes: {
    revenuePct: number | null;
    expensesPct: number | null;
    netProfitPct: number | null;
    cashPct: number | null;
    marginDeltaPts: number;
  };
}

export function buildDashboardKpis(params: {
  initialCashMinor: number;
  allTransactions: LedgerTransactionInput[];
  invoices: InvoiceReceivableInput[];
  window: DateWindow;
}): KpiComparisonResult {
  const { initialCashMinor, allTransactions, invoices, window } = params;

  const currentTx = allTransactions.filter((t) => {
    const d = new Date(t.date);
    return d >= window.start && d <= window.end;
  });

  const previousTx = allTransactions.filter((t) => {
    const d = new Date(t.date);
    return d >= window.prevStart && d <= window.prevEnd;
  });

  const current = calculatePeriodTotals(currentTx);
  const previous = calculatePeriodTotals(previousTx);

  const currentCash = calculateClosingCash(initialCashMinor, allTransactions, window.end);
  const prevCash = calculateClosingCash(initialCashMinor, allTransactions, window.prevEnd);
  const receivables = calculateOutstandingReceivables(invoices);

  return {
    current,
    previous,
    availableCashMinor: currentCash.closingCashMinor,
    previousCashMinor: prevCash.closingCashMinor,
    outstandingReceivablesMinor: receivables.totalReceivablesMinor,
    overdueReceivablesMinor: receivables.overdueReceivablesMinor,
    overdueCount: receivables.overdueCount,
    changes: {
      revenuePct: computePctChange(current.totalRevenueMinor, previous.totalRevenueMinor),
      expensesPct: computePctChange(current.totalExpensesMinor, previous.totalExpensesMinor),
      netProfitPct: computePctChange(current.netProfitMinor, previous.netProfitMinor),
      cashPct: computePctChange(currentCash.closingCashMinor, prevCash.closingCashMinor),
      marginDeltaPts:
        Math.round((current.profitMarginPct - previous.profitMarginPct) * 10) / 10,
    },
  };
}

export interface TrendBucket {
  key: string;
  label: string;
  revenueMinor: number;
  expensesMinor: number;
  netProfitMinor: number;
  cashInflowsMinor: number;
  cashOutflowsMinor: number;
  netCashFlowMinor: number;
}

export function buildTrendSeries(
  transactions: LedgerTransactionInput[],
  granularity: TrendGranularity
): TrendBucket[] {
  const buckets = new Map<string, TrendBucket>();

  const sorted = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  for (const tx of sorted) {
    const d = new Date(tx.date);
    let key: string;
    let label: string;

    switch (granularity) {
      case "daily":
        key = format(d, "yyyy-MM-dd");
        label = format(d, "dd MMM");
        break;
      case "weekly": {
        const wk = startOfWeek(d, { weekStartsOn: 1 });
        key = format(wk, "yyyy-MM-dd");
        label = `Wk ${format(wk, "dd MMM")}`;
        break;
      }
      case "quarterly": {
        const q = startOfQuarter(d);
        const qNum = Math.floor(q.getMonth() / 3) + 1;
        key = `${q.getFullYear()}-Q${qNum}`;
        label = `Q${qNum} ${q.getFullYear()}`;
        break;
      }
      case "monthly":
      default:
        key = format(d, "yyyy-MM");
        label = format(d, "MMM yyyy");
        break;
    }

    const existing = buckets.get(key) ?? {
      key,
      label,
      revenueMinor: 0,
      expensesMinor: 0,
      netProfitMinor: 0,
      cashInflowsMinor: 0,
      cashOutflowsMinor: 0,
      netCashFlowMinor: 0,
    };

    const amt = Math.round(tx.amountMinor);
    if (tx.type === "income") {
      existing.revenueMinor += amt;
      existing.cashInflowsMinor += amt;
    } else if (tx.type === "refund") {
      existing.revenueMinor = Math.max(0, existing.revenueMinor - amt);
      existing.cashOutflowsMinor += amt;
    } else if (tx.type === "expense") {
      existing.expensesMinor += amt;
      existing.cashOutflowsMinor += amt;
    } else if (tx.type === "adjustment") {
      existing.cashInflowsMinor += amt;
    }

    existing.netProfitMinor = existing.revenueMinor - existing.expensesMinor;
    existing.netCashFlowMinor = existing.cashInflowsMinor - existing.cashOutflowsMinor;
    buckets.set(key, existing);
  }

  return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
}

export function buildCategoryBreakdown(
  transactions: LedgerTransactionInput[],
  targetType: "income" | "expense"
): Array<{ category: string; amountMinor: number; sharePct: number; count: number }> {
  const map = new Map<string, { amountMinor: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== targetType) continue;
    const amt = Math.round(tx.amountMinor);
    grandTotal += amt;
    const prev = map.get(tx.category) ?? { amountMinor: 0, count: 0 };
    prev.amountMinor += amt;
    prev.count += 1;
    map.set(tx.category, prev);
  }

  return Array.from(map.entries())
    .map(([category, data]) => ({
      category,
      amountMinor: data.amountMinor,
      count: data.count,
      sharePct: safeMarginPct(data.amountMinor, grandTotal),
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}
