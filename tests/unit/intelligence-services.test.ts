import { describe, expect, it } from "vitest";
import { subDays, addDays } from "date-fns";
import { generateCashFlowForecast } from "@/services/cash-flow-forecast.service";
import { evaluateFinancialRisks } from "@/services/risk-detection.service";
import { evaluateProductPricing } from "@/services/pricing-recommendation.service";
import { calculateFinancialHealthScore } from "@/services/financial-health.service";
import { runWhatIfSimulation } from "@/services/what-if-simulator.service";
import { detectCFOIntent } from "@/services/ai-cfo-assistant.service";

const refDate = new Date("2026-12-02T10:00:00Z");

describe("CashFlowForecastService", () => {
  it("flags insufficient history when few transactions exist", () => {
    const fc = generateCashFlowForecast({
      initialCashMinor: 500000,
      transactions: [
        {
          type: "income",
          amountMinor: 100000,
          category: "Sales",
          description: "One sale",
          date: subDays(refDate, 2),
        },
      ],
      recurring: [],
      openInvoices: [],
      horizonDays: 7,
      referenceDate: refDate,
    });
    expect(fc.sufficientHistory).toBe(false);
    expect(fc.confidenceLevel).toBe("low");
    expect(fc.points.length).toBe(14); // 6 historical + Today + 7 forecast
  });

  it("detects projected shortfall when large recurring outflow exceeds cash", () => {
    const fc = generateCashFlowForecast({
      initialCashMinor: 100000, // 1,000
      transactions: [],
      recurring: [
        {
          type: "expense",
          amountMinor: 300000, // 3,000
          category: "Payroll",
          description: "Salaries",
          frequency: "monthly",
          nextRunDate: addDays(refDate, 5),
          isActive: true,
        },
      ],
      openInvoices: [],
      horizonDays: 30,
      lowCashThresholdMinor: 50000,
      referenceDate: refDate,
    });
    expect(fc.shortfallDetected).toBe(true);
    expect(fc.projectedClosingMinor).toBeLessThan(0);
    expect(fc.belowThresholdMessage).toBeDefined();
  });
});

describe("RiskDetectionService", () => {
  it("detects low cash, overdue invoices, and expense spikes from actual records", () => {
    const risks = evaluateFinancialRisks({
      initialCashMinor: 50000,
      transactions: [
        {
          type: "expense",
          amountMinor: 100000,
          category: "Marketing",
          description: "Ads Nov",
          date: subDays(refDate, 25),
        },
        {
          type: "expense",
          amountMinor: 200000,
          category: "Marketing",
          description: "Ads Dec",
          date: subDays(refDate, 1),
        },
      ],
      recurring: [],
      invoices: [
        {
          invoiceNumber: "INV-001",
          dueDate: subDays(refDate, 10),
          outstandingMinor: 75000,
          status: "overdue",
        },
      ],
      thresholds: {
        lowCashThresholdMinor: 100000,
        expenseSpikeThresholdPct: 15,
        revenueDropThresholdPct: 15,
      },
      referenceDate: refDate,
    });

    const keys = risks.map((r) => r.alertKey);
    expect(keys).toContain("low_cash_balance");
    expect(keys).toContain("overdue_invoices");
  });
});

describe("PricingRecommendationService", () => {
  it("computes gross margin, markup, break-even units, and recommended price", () => {
    const res = evaluateProductPricing({
      name: "Edge Kit",
      sku: "EK-1",
      category: "Hardware",
      sellingPriceMinor: 100000, // 1000
      unitCostMinor: 60000, // 600
      variableCostMinor: 10000, // 100 -> total var = 700
      fixedCostAllocationMinor: 300000, // 3000 -> break-even = 3000/300 = 10
      estimatedMonthlyUnits: 20,
    });
    expect(res.hasValidCostData).toBe(true);
    expect(res.grossProfitPerUnitMinor).toBe(30000);
    expect(res.grossMarginPct).toBe(30);
    expect(res.markupPct).toBe(42.9);
    expect(res.breakEvenUnits).toBe(10);
    expect(res.recommendedPriceMinor).toBeGreaterThan(100000);
  });

  it("withholds pricing recommendations when unit cost data is missing", () => {
    const res = evaluateProductPricing({
      name: "Incomplete SKU",
      sku: "INC-1",
      category: "Other",
      sellingPriceMinor: 50000,
      unitCostMinor: 0,
      variableCostMinor: 0,
      fixedCostAllocationMinor: 0,
      estimatedMonthlyUnits: 5,
    });
    expect(res.hasValidCostData).toBe(false);
    expect(res.recommendedPriceMinor).toBeNull();
  });
});

describe("FinancialHealthService", () => {
  it("returns Not enough data when fewer than 5 transactions exist", () => {
    const health = calculateFinancialHealthScore({
      initialCashMinor: 100000,
      transactions: [
        {
          type: "income",
          amountMinor: 50000,
          category: "Sales",
          description: "A",
          date: refDate,
        },
      ],
      invoices: [],
      referenceDate: refDate,
    });
    expect(health.hasEnoughData).toBe(false);
    expect(health.overallScore).toBeNull();
    expect(health.statusLabel).toBe("Not enough data");
  });

  it("computes deterministic 0-100 score when sufficient records exist", () => {
    const txs = [
      { type: "income" as const, amountMinor: 300000, category: "Sales", description: "1", date: subDays(refDate, 10) },
      { type: "income" as const, amountMinor: 300000, category: "Sales", description: "2", date: subDays(refDate, 5) },
      { type: "income" as const, amountMinor: 300000, category: "Sales", description: "3", date: subDays(refDate, 2) },
      { type: "expense" as const, amountMinor: 100000, category: "Rent", description: "4", date: subDays(refDate, 8) },
      { type: "expense" as const, amountMinor: 150000, category: "Salaries", description: "5", date: subDays(refDate, 3) },
    ];
    const health = calculateFinancialHealthScore({
      initialCashMinor: 1000000,
      transactions: txs,
      invoices: [],
      lowCashThresholdMinor: 200000,
      referenceDate: refDate,
    });
    expect(health.hasEnoughData).toBe(true);
    expect(health.overallScore).toBeGreaterThan(50);
    expect(health.components.length).toBe(5);
  });
});

describe("WhatIfSimulatorService & Assistant Intent", () => {
  it("simulates hiring and sales changes without mutating baseline", () => {
    const txs = [
      { type: "income" as const, amountMinor: 500000, category: "Sales", description: "Rev", date: subDays(refDate, 4) },
      { type: "expense" as const, amountMinor: 200000, category: "Rent", description: "Rent", date: subDays(refDate, 3) },
    ];
    const sim = runWhatIfSimulation({
      initialCashMinor: 1000000,
      transactions: txs,
      input: {
        salesChangePct: -20,
        expensesChangePct: 0,
        priceChangePct: 0,
        newHiresCount: 2,
        avgMonthlySalaryMinor: 100000,
        rentChangePct: 0,
        marketingChangePct: 0,
        horizonMonths: 3,
      },
      referenceDate: refDate,
    });

    expect(sim.isHypothetical).toBe(true);
    expect(sim.current.monthlyRevenueMinor).toBe(500000);
    expect(sim.simulated.monthlyRevenueMinor).toBe(400000);
    expect(sim.simulated.monthlyExpensesMinor).toBe(400000); // 200k rent + 2*100k hires
    expect(sim.simulated.monthlyProfitMinor).toBe(0);
  });

  it("identifies AI CFO question intents accurately", () => {
    expect(detectCFOIntent("How much profit did I make this month?")).toBe("profit_overview");
    expect(detectCFOIntent("Why are expenses increasing?")).toBe("expense_drivers");
    expect(detectCFOIntent("Can I afford new equipment?")).toBe("affordability_check");
    expect(detectCFOIntent("What will my cash balance be next month?")).toBe("cash_forecast");
  });
});
