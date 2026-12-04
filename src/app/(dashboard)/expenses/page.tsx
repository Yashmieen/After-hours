"use client";

import * as React from "react";
import { AlertTriangle, ArrowUpRight, TrendingDown } from "lucide-react";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TransactionLedger } from "@/components/transactions/transaction-ledger";
import { useChartColors } from "@/components/charts/theme-chart-wrapper";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import type { ExpenseAnalysisResult } from "@/services/expense-analysis.service";

interface ExpenseSummaryResponse {
  currency: string;
  analysis: ExpenseAnalysisResult;
  monthlyTrend: Array<{ label: string; expensesMinor: number }>;
}

export default function ExpensesPage() {
  const colors = useChartColors();
  const [data, setData] = React.useState<ExpenseSummaryResponse | null>(null);

  const loadAnalysis = React.useCallback(async () => {
    try {
      const res = await apiFetch<ExpenseSummaryResponse>("/api/expenses");
      setData(res);
    } catch {
      // Handled inside ledger
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadAnalysis();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAnalysis]);

  const currency = data?.currency || "INR";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">
          Smart Expense Management
        </h2>
        <p className="text-sm text-secondary-text">
          Analyze category spend, compare month-over-month shifts, and spot
          unusual spikes automatically.
        </p>
      </div>

      {data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Expense Analysis Summary */}
          <Card className="lg:col-span-5">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-danger" />
                Monthly Expense Analysis
              </CardTitle>
              <CardDescription>
                Calculated month-over-month variance & anomaly detection
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-xs text-secondary-text">Current Month</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {formatMoney(data.analysis.currentMonthTotalMinor, currency)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-secondary-text">Previous Month</p>
                  <p className="text-sm font-medium tabular-nums">
                    {formatMoney(data.analysis.previousMonthTotalMinor, currency)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {data.analysis.narrativeInsights.map((line, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-lg border border-border bg-background p-2.5 text-xs"
                  >
                    <ArrowUpRight className="h-4 w-4 text-primary-text shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </div>
                ))}
              </div>

              {data.analysis.unusualExpenses.length > 0 && (
                <div className="rounded-lg border border-warning/40 bg-warning-soft p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                    <AlertTriangle className="h-4 w-4" />
                    Unusual Expense Outliers
                  </div>
                  {data.analysis.unusualExpenses.map((u, idx) => (
                    <p key={idx} className="text-xs text-foreground">
                      <span className="font-medium">{u.description}</span> (
                      {formatMoney(u.amountMinor, currency)}) is{" "}
                      {u.deviationMultiplier}x your {u.category} average.
                    </p>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Category Comparison Table + Chart */}
          <Card className="lg:col-span-7">
            <CardHeader className="pb-2">
              <CardTitle>Category Comparison & Trend</CardTitle>
              <CardDescription>
                Current month vs previous month by category
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.monthlyTrend.map((m) => ({
                      label: m.label,
                      Expenses: minorToMajor(m.expensesMinor),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                    <XAxis dataKey="label" stroke={colors.axis} fontSize={11} />
                    <YAxis stroke={colors.axis} fontSize={11} width={56} />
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
                    <Bar dataKey="Expenses" fill={colors.secondaryNeutral} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {data.analysis.categoryComparisons.slice(0, 6).map((cat) => (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">{cat.category}</p>
                      <p className="text-[11px] text-secondary-text">
                        Prev: {formatMoney(cat.previousMonthMinor, currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums">
                        {formatMoney(cat.currentMonthMinor, currency)}
                      </p>
                      {cat.changePct !== null && (
                        <Badge
                          variant={cat.isUnusualSpike ? "danger" : "secondary"}
                          className="text-[10px]"
                        >
                          {cat.changePct >= 0 ? "+" : ""}
                          {cat.changePct}%
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <TransactionLedger mode="expense" onDataChanged={loadAnalysis} />
    </div>
  );
}
