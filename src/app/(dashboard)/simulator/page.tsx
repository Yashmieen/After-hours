"use client";

import * as React from "react";
import { FlaskConical, Info, RotateCcw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { useChartColors } from "@/components/charts/theme-chart-wrapper";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import type { WhatIfSimulationResult } from "@/services/what-if-simulator.service";

interface ScenarioState {
  salesChangePct: number;
  expensesChangePct: number;
  priceChangePct: number;
  newHiresCount: number;
  avgMonthlySalaryMinor: number;
  rentChangePct: number;
  marketingChangePct: number;
  horizonMonths: number;
}

const DEFAULT_SCENARIO: ScenarioState = {
  salesChangePct: 0,
  expensesChangePct: 0,
  priceChangePct: 0,
  newHiresCount: 0,
  avgMonthlySalaryMinor: 4500000,
  rentChangePct: 0,
  marketingChangePct: 0,
  horizonMonths: 3,
};

const PRESET_SCENARIOS: Array<{ label: string; patch: Partial<ScenarioState> }> = [
  { label: "Sales decrease 20%", patch: { ...DEFAULT_SCENARIO, salesChangePct: -20 } },
  { label: "Expenses increase 15%", patch: { ...DEFAULT_SCENARIO, expensesChangePct: 15 } },
  { label: "Prices increase 10%", patch: { ...DEFAULT_SCENARIO, priceChangePct: 10 } },
  { label: "Hire 2 employees", patch: { ...DEFAULT_SCENARIO, newHiresCount: 2 } },
  { label: "Rent increases 10%", patch: { ...DEFAULT_SCENARIO, rentChangePct: 10 } },
  { label: "Marketing +20%", patch: { ...DEFAULT_SCENARIO, marketingChangePct: 20 } },
];

export default function SimulatorPage() {
  const colors = useChartColors();
  const [scenario, setScenario] = React.useState<ScenarioState>(DEFAULT_SCENARIO);
  const [currency, setCurrency] = React.useState("INR");
  const [result, setResult] = React.useState<WhatIfSimulationResult | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const runSimulation = React.useCallback(async (params: ScenarioState) => {
    setError("");
    try {
      const res = await apiFetch<{
        currency: string;
        simulation: WhatIfSimulationResult;
      }>("/api/simulator/run", {
        method: "POST",
        body: JSON.stringify(params),
      });
      setCurrency(res.currency);
      setResult(res.simulation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void runSimulation(scenario);
    }, 150);
    return () => clearTimeout(timer);
  }, [scenario, runSimulation]);

  if (loading && !result) return <PageLoadingSkeleton rows={4} />;
  if (error && !result) {
    return (
      <ErrorState message={error} onRetry={() => runSimulation(scenario)} />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">
              What-If Financial Simulator
            </h2>
            <Badge variant="warning">Hypothetical Estimates</Badge>
          </div>
          <p className="text-sm text-secondary-text">
            Model revenue, expense, hiring, and pricing changes safely without
            modifying your real ledger.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setScenario(DEFAULT_SCENARIO)}
        >
          <RotateCcw className="h-4 w-4" />
          Reset Scenario
        </Button>
      </div>

      {/* Preset Scenario Buttons */}
      <div className="flex flex-wrap gap-2">
        {PRESET_SCENARIOS.map((preset) => (
          <Button
            key={preset.label}
            variant="outline"
            size="sm"
            onClick={() =>
              setScenario({ ...DEFAULT_SCENARIO, ...preset.patch })
            }
          >
            <FlaskConical className="h-3.5 w-3.5 text-primary-text" />
            {preset.label}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Controls */}
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle>Scenario Levers</CardTitle>
            <CardDescription>
              Adjust sliders or enter exact percentage shifts
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {[
              {
                key: "salesChangePct" as const,
                label: "Sales Volume Change (%)",
                min: -80,
                max: 150,
              },
              {
                key: "priceChangePct" as const,
                label: "Product Price Change (%)",
                min: -40,
                max: 100,
              },
              {
                key: "expensesChangePct" as const,
                label: "General Operating Expenses (%)",
                min: -50,
                max: 100,
              },
              {
                key: "rentChangePct" as const,
                label: "Rent Adjustment (%)",
                min: -30,
                max: 100,
              },
              {
                key: "marketingChangePct" as const,
                label: "Marketing Budget Change (%)",
                min: -80,
                max: 200,
              },
            ].map((slider) => (
              <div key={slider.key} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">{slider.label}</Label>
                  <span className="font-semibold tabular-nums text-primary-text">
                    {scenario[slider.key] >= 0 ? "+" : ""}
                    {scenario[slider.key]}%
                  </span>
                </div>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  value={scenario[slider.key]}
                  onChange={(e) =>
                    setScenario((prev) => ({
                      ...prev,
                      [slider.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[var(--primary)] cursor-pointer"
                />
              </div>
            ))}

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
              <div className="space-y-1.5">
                <Label className="text-xs">New Hires</Label>
                <Input
                  type="number"
                  min={0}
                  max={50}
                  value={scenario.newHiresCount}
                  onChange={(e) =>
                    setScenario((prev) => ({
                      ...prev,
                      newHiresCount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Avg Salary ({currency}/mo)</Label>
                <Input
                  type="number"
                  min={0}
                  value={minorToMajor(scenario.avgMonthlySalaryMinor)}
                  onChange={(e) =>
                    setScenario((prev) => ({
                      ...prev,
                      avgMonthlySalaryMinor: Math.max(
                        0,
                        Math.round((Number(e.target.value) || 0) * 100)
                      ),
                    }))
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Results & Comparison Chart */}
        {result && (
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                {
                  label: "Monthly Revenue",
                  current: formatMoney(result.current.monthlyRevenueMinor, currency),
                  sim: formatMoney(result.simulated.monthlyRevenueMinor, currency),
                },
                {
                  label: "Monthly Expenses",
                  current: formatMoney(result.current.monthlyExpensesMinor, currency),
                  sim: formatMoney(result.simulated.monthlyExpensesMinor, currency),
                },
                {
                  label: "Monthly Profit",
                  current: formatMoney(result.current.monthlyProfitMinor, currency),
                  sim: formatMoney(result.simulated.monthlyProfitMinor, currency),
                },
                {
                  label: `${result.horizonMonths}m Cash`,
                  current: formatMoney(result.current.cashMinor, currency),
                  sim: formatMoney(result.simulated.projectedCashMinor, currency),
                },
              ].map((card) => (
                <Card key={card.label}>
                  <CardContent className="p-4 space-y-1">
                    <p className="text-[11px] text-secondary-text">{card.label}</p>
                    <p className="text-base font-bold text-primary-text tabular-nums">
                      {card.sim}
                    </p>
                    <p className="text-[11px] text-secondary-text tabular-nums">
                      Curr: {card.current}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Baseline vs Hypothetical Cash Trajectory</CardTitle>
                <CardDescription>{result.disclaimer}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={result.monthlyComparisonSeries.map((pt) => ({
                        month: pt.month,
                        CurrentCash: minorToMajor(pt.currentCashMinor),
                        SimulatedCash: minorToMajor(pt.simulatedCashMinor),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                      <XAxis dataKey="month" stroke={colors.axis} fontSize={12} />
                      <YAxis stroke={colors.axis} fontSize={12} width={64} />
                      <Tooltip
                        formatter={(value) =>
                          formatMoney(Math.round(Number(value) * 100), currency)
                        }
                        contentStyle={{
                          backgroundColor: colors.tooltipBg,
                          borderColor: colors.tooltipBorder,
                          color: colors.tooltipText,
                          borderRadius: "0.75rem",
                          fontSize: "12px",
                        }}
                      />
                      <Bar
                        dataKey="CurrentCash"
                        name="Current Trajectory"
                        fill={colors.secondaryNeutral}
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="SimulatedCash"
                        name="Hypothetical Scenario"
                        fill={colors.primary}
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-3 flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-secondary-text">
                  <Info className="h-4 w-4 text-info shrink-0" />
                  <span>{result.disclaimer}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
