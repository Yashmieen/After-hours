"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TransactionLedger } from "@/components/transactions/transaction-ledger";
import { useChartColors } from "@/components/charts/theme-chart-wrapper";
import { apiFetch } from "@/lib/utils/api-client";
import { computePctChange, formatMoney, minorToMajor } from "@/lib/utils/money";
import { useAppSession } from "@/hooks/use-session";

interface IncomeSummaryResponse {
  currency: string;
  summary: {
    currentRevenueMinor: number;
    previousRevenueMinor: number;
    byCategory: Array<{ category: string; amountMinor: number; sharePct: number }>;
    byCustomer: Array<{ name: string; amountMinor: number }>;
    byProduct: Array<{ name: string; amountMinor: number }>;
    monthlyTrend: Array<{ label: string; revenueMinor: number }>;
  };
  customers: Array<{ id: string; name: string }>;
  products: Array<{ id: string; name: string }>;
}

export default function IncomePage() {
  const { dateRange, customStart, customEnd } = useAppSession();
  const colors = useChartColors();
  const [data, setData] = React.useState<IncomeSummaryResponse | null>(null);

  const loadSummary = React.useCallback(async () => {
    try {
      const qs = new URLSearchParams({ range: dateRange });
      if (dateRange === "custom" && customStart && customEnd) {
        qs.set("startDate", customStart);
        qs.set("endDate", customEnd);
      }
      const res = await apiFetch<IncomeSummaryResponse>(
        `/api/income?${qs.toString()}`
      );
      setData(res);
    } catch {
      // Handled inside ledger as well
    }
  }, [dateRange, customStart, customEnd]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadSummary();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSummary]);

  const currency = data?.currency || "INR";
  const pct = data
    ? computePctChange(
        data.summary.currentRevenueMinor,
        data.summary.previousRevenueMinor
      )
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">
          Income & Revenue Intelligence
        </h2>
        <p className="text-sm text-secondary-text">
          Track sales records, customer inflows, product revenue, and monthly
          growth.
        </p>
      </div>

      {data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4 text-success" />
                Period Revenue
              </CardTitle>
              <CardDescription>Net of refunds</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-3xl font-bold tabular-nums">
                  {formatMoney(data.summary.currentRevenueMinor, currency)}
                </p>
                <p className="mt-1 text-xs text-secondary-text">
                  Prior period:{" "}
                  {formatMoney(data.summary.previousRevenueMinor, currency)}
                  {pct !== null && ` (${pct >= 0 ? "+" : ""}${pct}%)`}
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <p className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                  By Category
                </p>
                {data.summary.byCategory.slice(0, 4).map((c) => (
                  <div key={c.category} className="flex justify-between text-xs">
                    <span>{c.category}</span>
                    <span className="font-medium tabular-nums">
                      {formatMoney(c.amountMinor, currency)} ({c.sharePct}%)
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="pb-2">
              <CardTitle>Monthly Revenue Trend</CardTitle>
              <CardDescription>Historical revenue performance</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.summary.monthlyTrend.map((m) => ({
                      label: m.label,
                      Revenue: minorToMajor(m.revenueMinor),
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
                    <Bar dataKey="Revenue" fill={colors.primary} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader className="pb-2">
              <CardTitle>Top Customers & Products</CardTitle>
              <CardDescription>Attribution in selected period</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-secondary-text uppercase text-[10px]">
                  Customers
                </p>
                {data.summary.byCustomer.length === 0 ? (
                  <p className="text-secondary-text">No customer-linked sales.</p>
                ) : (
                  data.summary.byCustomer.slice(0, 3).map((c) => (
                    <div key={c.name} className="flex justify-between gap-2">
                      <span className="truncate">{c.name}</span>
                      <span className="font-medium tabular-nums shrink-0">
                        {formatMoney(c.amountMinor, currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-1.5 pt-2 border-t border-border">
                <p className="font-semibold text-secondary-text uppercase text-[10px]">
                  Products
                </p>
                {data.summary.byProduct.length === 0 ? (
                  <p className="text-secondary-text">No product-linked sales.</p>
                ) : (
                  data.summary.byProduct.slice(0, 3).map((p) => (
                    <div key={p.name} className="flex justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="font-medium tabular-nums shrink-0">
                        {formatMoney(p.amountMinor, currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <TransactionLedger
        mode="income"
        onDataChanged={loadSummary}
        customers={data?.customers || []}
        products={data?.products || []}
      />
    </div>
  );
}
