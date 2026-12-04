"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Info,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { useChartColors } from "@/components/charts/theme-chart-wrapper";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import { useAppSession } from "@/hooks/use-session";
import type { CashFlowForecastResult } from "@/services/cash-flow-forecast.service";

interface CashFlowApiResponse {
  currency: string;
  summary: {
    openingBalanceMinor: number;
    cashInflowsMinor: number;
    cashOutflowsMinor: number;
    netCashFlowMinor: number;
    closingBalanceMinor: number;
  };
  upcomingInflows: CashFlowForecastResult["upcomingInflows"];
  upcomingOutflows: CashFlowForecastResult["upcomingOutflows"];
  forecast7: CashFlowForecastResult;
  forecast30: CashFlowForecastResult;
}

export function CashFlowIntelligenceView({
  defaultHorizon = 30,
  forecastFocused = false,
}: {
  defaultHorizon?: 7 | 30;
  forecastFocused?: boolean;
}) {
  const { dateRange, customStart, customEnd } = useAppSession();
  const colors = useChartColors();
  const [horizon, setHorizon] = React.useState<7 | 30>(defaultHorizon);
  const [data, setData] = React.useState<CashFlowApiResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ range: dateRange });
      if (dateRange === "custom" && customStart && customEnd) {
        qs.set("startDate", customStart);
        qs.set("endDate", customEnd);
      }
      const res = await apiFetch<CashFlowApiResponse>(
        `/api/cash-flow?${qs.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cash flow");
    } finally {
      setLoading(false);
    }
  }, [dateRange, customStart, customEnd]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  if (loading && !data) return <PageLoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorState message={error} onRetry={loadData} />;
  if (!data) return null;

  const currency = data.currency;
  const activeForecast = horizon === 7 ? data.forecast7 : data.forecast30;

  const chartPoints = activeForecast.points.map((pt) => ({
    label: pt.label,
    ActualCash: pt.actualCashMinor !== undefined ? minorToMajor(pt.actualCashMinor) : null,
    ProjectedCash: pt.isProjected ? minorToMajor(pt.projectedCashMinor) : null,
    Inflow: minorToMajor(pt.expectedInflowMinor),
    Outflow: minorToMajor(pt.expectedOutflowMinor),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {forecastFocused
              ? "Deterministic Cash Flow Forecast"
              : "Cash Flow Intelligence"}
          </h2>
          <p className="text-sm text-secondary-text">
            {forecastFocused
              ? "Short-term and 30-day liquidity projections derived from historical ledger velocity and scheduled cash events."
              : "Monitor actual cash inflows, outflows, closing balances, and forward liquidity projections."}
          </p>
        </div>
        <Tabs
          value={String(horizon)}
          onValueChange={(v) => setHorizon(Number(v) === 7 ? 7 : 30)}
        >
          <TabsList>
            <TabsTrigger value="7">7-Day Forecast</TabsTrigger>
            <TabsTrigger value="30">30-Day Forecast</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Period Summary Cards */}
      {!forecastFocused && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: "Opening Balance",
              value: formatMoney(data.summary.openingBalanceMinor, currency),
            },
            {
              label: "Cash Inflows",
              value: `+${formatMoney(data.summary.cashInflowsMinor, currency)}`,
              color: "text-success",
            },
            {
              label: "Cash Outflows",
              value: `-${formatMoney(data.summary.cashOutflowsMinor, currency)}`,
              color: "text-danger",
            },
            {
              label: "Net Cash Flow",
              value: formatMoney(data.summary.netCashFlowMinor, currency),
              color:
                data.summary.netCashFlowMinor >= 0
                  ? "text-success"
                  : "text-danger",
            },
            {
              label: "Closing Balance",
              value: formatMoney(data.summary.closingBalanceMinor, currency),
              color: "text-primary-text",
            },
          ].map((item) => (
            <Card key={item.label}>
              <CardContent className="p-4">
                <p className="text-xs text-secondary-text">{item.label}</p>
                <p
                  className={`mt-1.5 text-lg font-semibold tabular-nums ${
                    item.color || ""
                  }`}
                >
                  {item.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Warning / Shortfall Banner */}
      {(activeForecast.shortfallDetected || activeForecast.belowThresholdMessage) && (
        <Card className="border-warning/40 bg-warning-soft/50">
          <CardContent className="flex items-start gap-3 p-4">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-foreground">
                {activeForecast.shortfallDetected
                  ? `Potential Cash Shortfall Detected (${activeForecast.shortfallDate})`
                  : "Projected Cash Buffer Alert"}
              </p>
              <p className="text-xs text-foreground/90">
                {activeForecast.belowThresholdMessage ||
                  `Projected balance reaches -${formatMoney(
                    activeForecast.shortfallAmountMinor ?? 0,
                    currency
                  )} on ${activeForecast.shortfallDate}.`}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Forecast KPIs + Main Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary-text" />
                {horizon}-Day Outlook
              </CardTitle>
              <Badge
                variant={
                  activeForecast.confidenceLevel === "good"
                    ? "success"
                    : activeForecast.confidenceLevel === "moderate"
                    ? "info"
                    : "warning"
                }
                className="capitalize"
              >
                {activeForecast.confidenceLevel} confidence
              </Badge>
            </div>
            <CardDescription>Actual vs projected liquidity</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-1.5 border-b border-border">
              <span className="text-secondary-text">Actual Cash Today</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(activeForecast.openingCashMinor, currency)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border">
              <span className="text-secondary-text">Expected Income</span>
              <span className="font-semibold text-success tabular-nums">
                +{formatMoney(activeForecast.totalExpectedInflowMinor, currency)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border">
              <span className="text-secondary-text">Expected Expenses</span>
              <span className="font-semibold text-danger tabular-nums">
                -{formatMoney(activeForecast.totalExpectedOutflowMinor, currency)}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="font-medium">Projected Cash ({horizon}d)</span>
              <span className="text-lg font-bold text-primary-text tabular-nums">
                {formatMoney(activeForecast.projectedClosingMinor, currency)}
              </span>
            </div>

            <div className="rounded-lg border border-border bg-background p-3 text-xs text-secondary-text flex items-start gap-2">
              <Info className="h-4 w-4 text-info shrink-0 mt-0.5" />
              <span>{activeForecast.confidenceNote}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader className="pb-2">
            <CardTitle>Actual vs Projected Cash Balance</CardTitle>
            <CardDescription>
              Solid neutral = historical actual cash • Dashed gold = deterministic{" "}
              {horizon}-day projection
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                  <XAxis dataKey="label" stroke={colors.axis} fontSize={11} />
                  <YAxis stroke={colors.axis} fontSize={11} width={64} />
                  <ReferenceLine y={0} stroke={colors.danger} strokeDasharray="3 3" />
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
                  <Area
                    type="monotone"
                    dataKey="ActualCash"
                    name="Actual Balance"
                    stroke={colors.secondaryNeutral}
                    fill={colors.secondaryNeutral}
                    fillOpacity={0.14}
                    strokeWidth={2.5}
                    connectNulls={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="ProjectedCash"
                    name="Projected Balance"
                    stroke={colors.primary}
                    fill={colors.primary}
                    fillOpacity={0.18}
                    strokeWidth={2.5}
                    strokeDasharray="5 5"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming Inflows & Outflows */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowDownLeft className="h-4 w-4 text-success" />
              Upcoming Scheduled Inflows
            </CardTitle>
            <CardDescription>Recurring retainers & open invoice due dates</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.upcomingInflows.length === 0 ? (
              <p className="py-6 text-center text-xs text-secondary-text">
                No scheduled inflows in the next 30 days.
              </p>
            ) : (
              data.upcomingInflows.map((inf, idx) => (
                <div
                  key={`${inf.date}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">{inf.description}</p>
                    <p className="text-[11px] text-secondary-text">
                      {inf.date} • {inf.source}
                    </p>
                  </div>
                  <span className="font-semibold text-success tabular-nums">
                    +{formatMoney(inf.amountMinor, currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowUpRight className="h-4 w-4 text-danger" />
              Upcoming Scheduled Outflows
            </CardTitle>
            <CardDescription>Recurring payroll, rent, and vendor obligations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.upcomingOutflows.length === 0 ? (
              <p className="py-6 text-center text-xs text-secondary-text">
                No scheduled recurring outflows in the next 30 days.
              </p>
            ) : (
              data.upcomingOutflows.map((out, idx) => (
                <div
                  key={`${out.date}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">{out.description}</p>
                    <p className="text-[11px] text-secondary-text">
                      {out.date} • {out.source}
                    </p>
                  </div>
                  <span className="font-semibold text-danger tabular-nums">
                    -{formatMoney(out.amountMinor, currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
