import { describe, expect, it } from "vitest";
import {
  computePctChange,
  formatMoney,
  minorToMajor,
  parseDecimalToMinor,
  safeMarginPct,
} from "@/lib/utils/money";
import {
  buildCategoryBreakdown,
  buildDashboardKpis,
  buildTrendSeries,
  calculateClosingCash,
  calculateOutstandingReceivables,
  calculatePeriodTotals,
  resolveDateWindow,
} from "@/services/financial-calculation.service";

describe("Monetary precision helpers", () => {
  it("converts decimal strings and floats to minor units without IEEE-754 drift", () => {
    expect(parseDecimalToMinor("19.99")).toBe(1999);
    expect(parseDecimalToMinor(19.99)).toBe(1999);
    expect(parseDecimalToMinor("1,25,000.50")).toBe(12500050);
    expect(parseDecimalToMinor("-450.25")).toBe(-45025);
    expect(minorToMajor(1999)).toBe(19.99);
  });

  it("guards against division by zero in margin and pct change", () => {
    expect(safeMarginPct(5000, 0)).toBe(0);
    expect(safeMarginPct(2500, 10000)).toBe(25);
    expect(computePctChange(100, 0)).toBeNull();
    expect(computePctChange(0, 0)).toBe(0);
    expect(computePctChange(120, 100)).toBe(20);
  });

  it("formats INR and USD money strings cleanly", () => {
    expect(formatMoney(150000, "USD")).toContain("1,500.00");
    expect(formatMoney(150000, "INR")).toContain("1,500.00");
  });
});

describe("FinancialCalculationService", () => {
  const sampleTx = [
    {
      type: "income" as const,
      amountMinor: 500000, // 5,000
      category: "SaaS Subscriptions",
      description: "Plan A",
      date: "2026-12-01T10:00:00Z",
    },
    {
      type: "income" as const,
      amountMinor: 300000, // 3,000
      category: "Consulting Services",
      description: "Audit",
      date: "2026-12-02T10:00:00Z",
    },
    {
      type: "refund" as const,
      amountMinor: 50000, // 500 refund
      category: "SaaS Subscriptions",
      description: "Partial credit",
      date: "2026-12-02T11:00:00Z",
    },
    {
      type: "expense" as const,
      amountMinor: 150000, // 1,500 COGS
      category: "Inventory",
      description: "Hardware batch",
      date: "2026-12-01T12:00:00Z",
    },
    {
      type: "expense" as const,
      amountMinor: 200000, // 2,000 OpEx
      category: "Salaries",
      description: "Payroll",
      date: "2026-12-02T12:00:00Z",
    },
    {
      type: "transfer" as const,
      amountMinor: 999900, // Internal transfer shouldn't inflate revenue/expenses
      category: "Bank",
      description: "Internal sweep",
      date: "2026-12-02T14:00:00Z",
    },
  ];

  it("calculates net revenue, COGS, gross profit, net profit, and margins accurately", () => {
    const totals = calculatePeriodTotals(sampleTx);
    expect(totals.grossRevenueMinor).toBe(800000);
    expect(totals.refundsMinor).toBe(50000);
    expect(totals.totalRevenueMinor).toBe(750000); // 7,500
    expect(totals.cogsMinor).toBe(150000); // 1,500
    expect(totals.grossProfitMinor).toBe(600000); // 6,000
    expect(totals.totalExpensesMinor).toBe(350000); // 3,500
    expect(totals.netProfitMinor).toBe(400000); // 4,000
    expect(totals.profitMarginPct).toBe(53.3);
    expect(totals.grossMarginPct).toBe(80);
  });

  it("handles zero revenue gracefully without NaN", () => {
    const totals = calculatePeriodTotals([
      {
        type: "expense",
        amountMinor: 10000,
        category: "Rent",
        description: "Office",
        date: "2026-12-01",
      },
    ]);
    expect(totals.totalRevenueMinor).toBe(0);
    expect(totals.netProfitMinor).toBe(-10000);
    expect(totals.profitMarginPct).toBe(0);
  });

  it("computes closing cash balance from opening cash + inflows - outflows", () => {
    const cash = calculateClosingCash(1000000, sampleTx);
    // 10,000 + 8,000 - (500 + 1,500 + 2,000) = 14,000 (1,400,000 minor)
    expect(cash.cashInflowsMinor).toBe(800000);
    expect(cash.cashOutflowsMinor).toBe(400000);
    expect(cash.closingCashMinor).toBe(1400000);
  });

  it("computes outstanding and overdue receivables accurately", () => {
    const rec = calculateOutstandingReceivables(
      [
        {
          status: "overdue",
          totalMinor: 50000,
          paidMinor: 10000,
          dueDate: "2026-11-01",
        },
        {
          status: "sent",
          totalMinor: 30000,
          paidMinor: 0,
          dueDate: "2026-12-20",
        },
        {
          status: "paid",
          totalMinor: 20000,
          paidMinor: 20000,
          dueDate: "2026-11-10",
        },
        {
          status: "draft",
          totalMinor: 10000,
          paidMinor: 0,
          dueDate: "2026-12-25",
        },
      ],
      new Date("2026-12-02T00:00:00Z")
    );
    expect(rec.totalReceivablesMinor).toBe(70000);
    expect(rec.overdueReceivablesMinor).toBe(40000);
    expect(rec.overdueCount).toBe(1);
    expect(rec.openInvoicesCount).toBe(2);
  });

  it("builds category breakdowns, trend series, and dashboard KPIs", () => {
    const window = resolveDateWindow(
      "this_month",
      null,
      null,
      new Date("2026-12-02T12:00:00Z")
    );
    const kpis = buildDashboardKpis({
      initialCashMinor: 1000000,
      allTransactions: sampleTx,
      invoices: [],
      window,
    });
    expect(kpis.current.totalRevenueMinor).toBe(750000);
    expect(kpis.availableCashMinor).toBe(1400000);

    const expBreakdown = buildCategoryBreakdown(sampleTx, "expense");
    expect(expBreakdown[0].category).toBe("Salaries");

    const trends = buildTrendSeries(sampleTx, "daily");
    expect(trends.length).toBe(2);
  });
});
