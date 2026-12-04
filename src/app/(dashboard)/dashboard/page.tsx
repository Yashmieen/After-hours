"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  Clock,
  CreditCard,
  HeartPulse,
  HelpCircle,
  Lightbulb,
  Package,
  Receipt,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { useAppSession } from "@/hooks/use-session";
import { useChartColors } from "@/components/charts/theme-chart-wrapper";
import { AskAiCfoVoiceOrb } from "@/components/assistant/ai-cfo-voice-orb";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";
import type { BusinessFinancialSnapshot } from "@/services/business-snapshot.service";
import type { TrendGranularity } from "@/services/financial-calculation.service";

const emptySubscribe = () => () => {};

function useClientGreeting(): string {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => {
      const hour = new Date().getHours();
      if (hour < 12) return "Good morning";
      if (hour < 17) return "Good afternoon";
      return "Good evening";
    },
    () => "Welcome back"
  );
}

export default function DashboardPage() {
  const greeting = useClientGreeting();
  const {
    user,
    dateRange,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
  } = useAppSession();
  const colors = useChartColors();

  const [granularity, setGranularity] = React.useState<TrendGranularity>("monthly");
  const [snapshot, setSnapshot] = React.useState<BusinessFinancialSnapshot | null>(null);
  const [trendSeries, setTrendSeries] = React.useState<BusinessFinancialSnapshot["trends"]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [orbOpen, setOrbOpen] = React.useState(false);

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ range: dateRange, granularity });
      if (dateRange === "custom" && customStart && customEnd) {
        qs.set("startDate", customStart);
        qs.set("endDate", customEnd);
      }
      const trendRange =
        dateRange === "today" ||
        dateRange === "this_week" ||
        (dateRange === "this_month" &&
          (granularity === "monthly" || granularity === "quarterly"))
          ? "last_3_months"
          : dateRange;

      const [overview, trendsRes] = await Promise.all([
        apiFetch<BusinessFinancialSnapshot>(`/api/dashboard/overview?${qs.toString()}`),
        apiFetch<{ trends: BusinessFinancialSnapshot["trends"] }>(
          `/api/dashboard/trends?range=${trendRange}&granularity=${granularity}${
            trendRange === "custom" && customStart && customEnd
              ? `&startDate=${customStart}&endDate=${customEnd}`
              : ""
          }`
        ),
      ]);
      setSnapshot(overview);
      setTrendSeries(trendsRes.trends);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [dateRange, customStart, customEnd, granularity]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(t);
  }, [loadDashboard]);

  if (loading && !snapshot) {
    return <PageLoadingSkeleton rows={5} />;
  }

  if (error && !snapshot) {
    return <ErrorState message={error} onRetry={loadDashboard} />;
  }

  if (!snapshot) {
    return (
      <EmptyState
        title="No business financial data yet"
        description="Start by adding your first income or expense transaction."
        action={
          <Button asChild>
            <Link href="/transactions">Add Transaction</Link>
          </Button>
        }
      />
    );
  }

  const currency = snapshot.business.currency;
  const k = snapshot.kpis;

  const chartData = trendSeries.map((t) => ({
    label: t.label,
    Revenue: minorToMajor(t.revenueMinor),
    Expenses: minorToMajor(t.expensesMinor),
    NetProfit: minorToMajor(t.netProfitMinor),
    NetCashFlow: minorToMajor(t.netCashFlowMinor),
  }));

  const kpiCards = [
    {
      title: "Total Revenue",
      value: formatMoney(k.current.totalRevenueMinor, currency),
      prev: `Prev: ${formatMoney(k.previous.totalRevenueMinor, currency)}`,
      pct: k.changes.revenuePct,
      positiveIsGood: true,
      icon: TrendingUp,
      accent: "text-success bg-success-soft",
      tooltip:
        "Sum of recorded income transactions minus refunds for the selected period.",
    },
    {
      title: "Total Expenses",
      value: formatMoney(k.current.totalExpensesMinor, currency),
      prev: `Prev: ${formatMoney(k.previous.totalExpensesMinor, currency)}`,
      pct: k.changes.expensesPct,
      positiveIsGood: false,
      icon: TrendingDown,
      accent: "text-danger bg-danger-soft",
      tooltip:
        "Sum of all valid operating and COGS expense transactions in the selected period.",
    },
    {
      title: "Net Profit",
      value: formatMoney(k.current.netProfitMinor, currency),
      prev: `Prev: ${formatMoney(k.previous.netProfitMinor, currency)}`,
      pct: k.changes.netProfitPct,
      positiveIsGood: true,
      icon: Activity,
      accent: "text-primary-text bg-primary-soft",
      tooltip: "Net Revenue minus Total Expenses (accrual-style period profit).",
    },
    {
      title: "Available Cash Balance",
      value: formatMoney(k.availableCashMinor, currency),
      prev: `Prior end: ${formatMoney(k.previousCashMinor, currency)}`,
      pct: k.changes.cashPct,
      positiveIsGood: true,
      icon: Wallet,
      accent: "text-info bg-info-soft",
      tooltip:
        "Opening cash balance plus cumulative cash inflows minus cumulative cash outflows.",
    },
    {
      title: "Profit Margin",
      value: `${k.current.profitMarginPct}%`,
      prev: `Prev: ${k.previous.profitMarginPct}% (${k.changes.marginDeltaPts >= 0 ? "+" : ""}${k.changes.marginDeltaPts} pts)`,
      pct: k.changes.marginDeltaPts,
      isPointDelta: true,
      positiveIsGood: true,
      icon: BadgePercent,
      accent: "text-primary-text bg-primary-soft",
      tooltip: "(Net Profit / Total Revenue) × 100. Guarded at 0% if revenue is zero.",
    },
    {
      title: "Outstanding Receivables",
      value: formatMoney(k.outstandingReceivablesMinor, currency),
      prev: `${k.overdueCount} overdue (${formatMoney(k.overdueReceivablesMinor, currency)})`,
      pct: null,
      positiveIsGood: false,
      icon: Receipt,
      accent: "text-warning bg-warning-soft",
      tooltip:
        "Sum of unpaid balances (Total - Paid) across open sent and overdue customer invoices.",
    },
  ];

  const hasAnyTransactions = snapshot.recentTransactions.length > 0;

  return (
    <div className="space-y-6">
      {/* Greeting & Date Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
            {greeting}, {user?.name?.split(" ")[0] || "Founder"}
          </h2>
          <p className="text-sm text-secondary-text">
            Here&apos;s your business financial overview for{" "}
            <span className="font-medium text-foreground">{snapshot.window.label}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dateRange === "custom" && (
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 w-36 text-xs"
              />
              <span className="text-xs text-secondary-text">to</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 w-36 text-xs"
              />
            </div>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setOrbOpen(true)}
            className="border-primary/40 hover:border-primary hover:bg-primary-soft/50"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary-text" />
            Ask AI CFO
          </Button>
          <Button size="sm" asChild>
            <Link href="/transactions?new=voice">+ Add Transaction</Link>
          </Button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isPositive = (card.pct ?? 0) >= 0;
          const isGood = card.positiveIsGood ? isPositive : !isPositive;

          return (
            <Card
              key={card.title}
              className="transition-all duration-150 hover:border-primary/40 hover:-translate-y-0.5"
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-secondary-text">
                      {card.title}
                    </span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          className="text-secondary-text hover:text-foreground cursor-pointer"
                          aria-label={`Explain ${card.title}`}
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{card.tooltip}</TooltipContent>
                    </Tooltip>
                  </div>
                  <div
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg",
                      card.accent
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <p className="text-2xl font-semibold tracking-tight tabular-nums">
                    {card.value}
                  </p>
                  {card.pct !== null && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums",
                        isGood
                          ? "bg-success-soft text-success"
                          : "bg-danger-soft text-danger"
                      )}
                    >
                      {isPositive ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      {Math.abs(card.pct)}
                      {card.isPointDelta ? " pts" : "%"}
                    </span>
                  )}
                </div>

                <p className="mt-1.5 text-xs text-secondary-text">{card.prev}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Main Chart + Financial Health Score */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2">
            <div>
              <CardTitle>Revenue vs Expenses</CardTitle>
              <CardDescription>
                Actual ledger inflows and outflows across time
              </CardDescription>
            </div>
            <Tabs
              value={granularity}
              onValueChange={(v) => setGranularity(v as TrendGranularity)}
            >
              <TabsList className="h-8">
                <TabsTrigger value="daily" className="text-xs px-2.5 h-6">
                  Daily
                </TabsTrigger>
                <TabsTrigger value="weekly" className="text-xs px-2.5 h-6">
                  Weekly
                </TabsTrigger>
                <TabsTrigger value="monthly" className="text-xs px-2.5 h-6">
                  Monthly
                </TabsTrigger>
                <TabsTrigger value="quarterly" className="text-xs px-2.5 h-6">
                  Quarterly
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent className="pt-2">
            {chartData.length === 0 ? (
              <div className="flex h-72 items-center justify-center text-sm text-secondary-text">
                No transactions in the selected period to chart.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={6}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={colors.grid}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      stroke={colors.axis}
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke={colors.axis}
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      width={60}
                    />
                    <RechartsTooltip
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
                      dataKey="Revenue"
                      fill={colors.primary}
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="Expenses"
                      fill={colors.secondaryNeutral}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Financial Health Score */}
        <Card className="lg:col-span-4 flex flex-col justify-between">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-primary-text" />
                Financial Health
              </CardTitle>
              <Badge
                variant={
                  !snapshot.health.hasEnoughData
                    ? "secondary"
                    : (snapshot.health.overallScore ?? 0) >= 75
                    ? "success"
                    : (snapshot.health.overallScore ?? 0) >= 55
                    ? "warning"
                    : "danger"
                }
              >
                {snapshot.health.statusLabel}
              </Badge>
            </div>
            <CardDescription>
              Internal decision-support indicator (0–100)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!snapshot.health.hasEnoughData ? (
              <div className="rounded-lg border border-border bg-background p-4 text-xs text-secondary-text">
                <p className="font-medium text-foreground">Not enough data</p>
                <p className="mt-1">{snapshot.health.recommendations[0]}</p>
              </div>
            ) : (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold tracking-tight tabular-nums text-primary-text">
                    {snapshot.health.overallScore}
                  </span>
                  <span className="text-sm text-secondary-text">/ 100</span>
                </div>
                <div className="space-y-2.5">
                  {snapshot.health.components.map((comp) => {
                    const pct = Math.round((comp.score / comp.maxScore) * 100);
                    return (
                      <div key={comp.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-foreground font-medium">
                            {comp.name}
                          </span>
                          <span className="text-secondary-text tabular-nums">
                            {comp.score}/{comp.maxScore}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              comp.status === "strong"
                                ? "bg-success"
                                : comp.status === "fair"
                                ? "bg-warning"
                                : "bg-danger"
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            <Button variant="outline" size="sm" className="w-full" asChild>
              <Link href="/health">
                View Full Health Breakdown
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Charts: Revenue Breakdown, Expense Distribution, Net Profit Trend, Cash Flow Trend */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Revenue Breakdown */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Revenue Breakdown</CardTitle>
            <CardDescription>Income share by category</CardDescription>
          </CardHeader>
          <CardContent>
            {snapshot.revenueBreakdown.length === 0 ? (
              <p className="py-12 text-center text-xs text-secondary-text">
                No revenue records in this period.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={snapshot.revenueBreakdown}
                        dataKey="amountMinor"
                        nameKey="category"
                        innerRadius={44}
                        outerRadius={72}
                        paddingAngle={2}
                      >
                        {snapshot.revenueBreakdown.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={colors.palette[idx % colors.palette.length]}
                          />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        formatter={(value) =>
                          formatMoney(Number(value), currency)
                        }
                        contentStyle={{
                          backgroundColor: colors.tooltipBg,
                          borderColor: colors.tooltipBorder,
                          color: colors.tooltipText,
                          borderRadius: "0.75rem",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {snapshot.revenueBreakdown.slice(0, 5).map((item, idx) => (
                    <div
                      key={item.category}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              colors.palette[idx % colors.palette.length],
                          }}
                        />
                        <span className="truncate">{item.category}</span>
                      </div>
                      <span className="font-medium tabular-nums shrink-0">
                        {item.sharePct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Expense Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Expense Category Distribution</CardTitle>
            <CardDescription>Top cost centers for {snapshot.window.label}</CardDescription>
          </CardHeader>
          <CardContent>
            {snapshot.expenseBreakdown.length === 0 ? (
              <p className="py-12 text-center text-xs text-secondary-text">
                No expense records in this period.
              </p>
            ) : (
              <div className="space-y-3 pt-1">
                {snapshot.expenseBreakdown.slice(0, 6).map((item, idx) => (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{item.category}</span>
                      <span className="tabular-nums text-secondary-text">
                        {formatMoney(item.amountMinor, currency)} ({item.sharePct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, item.sharePct)}%`,
                          backgroundColor:
                            colors.palette[(idx + 1) % colors.palette.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Net Profit Trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Net Profit Trend</CardTitle>
            <CardDescription>Profitability trajectory across periods</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                  <XAxis dataKey="label" stroke={colors.axis} fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke={colors.axis} fontSize={11} tickLine={false} axisLine={false} width={56} />
                  <RechartsTooltip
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
                  <Line
                    type="monotone"
                    dataKey="NetProfit"
                    name="Net Profit"
                    stroke={colors.success}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Cash Flow Trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Net Cash Flow Trend</CardTitle>
            <CardDescription>Cash inflows minus cash outflows</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                  <XAxis dataKey="label" stroke={colors.axis} fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke={colors.axis} fontSize={11} tickLine={false} axisLine={false} width={56} />
                  <RechartsTooltip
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
                    dataKey="NetCashFlow"
                    name="Net Cash Flow"
                    stroke={colors.primary}
                    fill={colors.primary}
                    fillOpacity={0.16}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Intelligence Row: AI Recommendations + Risk Alerts + Upcoming Payments */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* AI Recommendations */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-primary-text" />
                AI Recommendations
              </CardTitle>
              <CardDescription>Prioritized actions from live data</CardDescription>
            </div>
            <Link href="/insights" className="text-xs font-medium text-primary-text hover:underline">
              See all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.recommendations.slice(0, 3).map((rec) => (
              <div
                key={rec.recKey}
                className="rounded-lg border border-border bg-background p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground">{rec.title}</p>
                  <Badge
                    variant={rec.priority === "high" ? "danger" : "default"}
                    className="text-[10px] shrink-0"
                  >
                    {rec.priority}
                  </Badge>
                </div>
                <p className="text-xs text-secondary-text">{rec.description}</p>
                <p className="text-[11px] font-medium text-success">{rec.impact}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Risk Alerts */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-warning" />
                Risk Alerts
              </CardTitle>
              <CardDescription>Threshold & anomaly monitoring</CardDescription>
            </div>
            <Link href="/risks" className="text-xs font-medium text-primary-text hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.risks.length === 0 ? (
              <p className="py-8 text-center text-xs text-secondary-text">
                No active risks detected. All thresholds healthy.
              </p>
            ) : (
              snapshot.risks.slice(0, 3).map((risk) => (
                <div
                  key={risk.alertKey}
                  className="rounded-lg border border-border bg-background p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold">{risk.title}</p>
                    <Badge
                      variant={
                        risk.level === "high"
                          ? "danger"
                          : risk.level === "medium"
                          ? "warning"
                          : "info"
                      }
                      className="text-[10px] uppercase shrink-0"
                    >
                      {risk.level}
                    </Badge>
                  </div>
                  <p className="text-xs text-secondary-text">{risk.description}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Upcoming Scheduled Payments */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-info" />
                Upcoming Payments
              </CardTitle>
              <CardDescription>Next 30 days scheduled cash events</CardDescription>
            </div>
            <Link href="/cash-flow" className="text-xs font-medium text-primary-text hover:underline">
              Forecast
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {snapshot.upcomingPayments.length === 0 ? (
              <p className="py-8 text-center text-xs text-secondary-text">
                No upcoming scheduled inflows or outflows.
              </p>
            ) : (
              snapshot.upcomingPayments.slice(0, 5).map((item, idx) => (
                <div
                  key={`${item.date}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-medium truncate">{item.description}</p>
                    <p className="text-[11px] text-secondary-text">{item.date}</p>
                  </div>
                  <span
                    className={cn(
                      "font-semibold tabular-nums shrink-0",
                      item.direction === "inflow" ? "text-success" : "text-danger"
                    )}
                  >
                    {item.direction === "inflow" ? "+" : "-"}
                    {formatMoney(item.amountMinor, currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recent Transactions, Top Products, Outstanding Invoices */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Recent Transactions */}
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary-text" />
                Recent Transactions
              </CardTitle>
              <CardDescription>Latest recorded ledger entries</CardDescription>
            </div>
            <Link href="/transactions" className="text-xs font-medium text-primary-text hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {!hasAnyTransactions ? (
              <p className="py-8 text-center text-xs text-secondary-text">
                No transactions yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {snapshot.recentTransactions.slice(0, 6).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between py-2.5 text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{tx.description}</p>
                      <p className="text-[11px] text-secondary-text">
                        {tx.category} • {tx.date.slice(0, 10)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "font-semibold tabular-nums shrink-0",
                        tx.type === "income"
                          ? "text-success"
                          : tx.type === "expense" || tx.type === "refund"
                          ? "text-danger"
                          : "text-foreground"
                      )}
                    >
                      {tx.type === "income" ? "+" : tx.type === "expense" || tx.type === "refund" ? "-" : ""}
                      {formatMoney(tx.amountMinor, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top Products */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-4 w-4 text-primary-text" />
                Top Products
              </CardTitle>
              <CardDescription>By monthly profit</CardDescription>
            </div>
            <Link href="/pricing" className="text-xs font-medium text-primary-text hover:underline">
              Advisor
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {snapshot.topProducts.length === 0 ? (
              <p className="py-8 text-center text-xs text-secondary-text">
                No active products configured.
              </p>
            ) : (
              snapshot.topProducts.slice(0, 4).map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-border bg-background p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{p.name}</span>
                    <Badge variant="success" className="text-[10px] shrink-0">
                      {p.grossMarginPct}%
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-secondary-text tabular-nums">
                    Price: {formatMoney(p.sellingPriceMinor, currency)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Outstanding Invoices */}
        <Card className="lg:col-span-4">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-warning" />
                Outstanding Invoices
              </CardTitle>
              <CardDescription>Pending & overdue receivables</CardDescription>
            </div>
            <Link href="/invoices" className="text-xs font-medium text-primary-text hover:underline">
              Invoices
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {snapshot.outstandingInvoices.length === 0 ? (
              <p className="py-8 text-center text-xs text-secondary-text">
                All issued invoices are settled.
              </p>
            ) : (
              snapshot.outstandingInvoices.slice(0, 4).map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold">{inv.invoiceNumber}</span>
                      <Badge
                        variant={inv.status === "overdue" ? "danger" : "warning"}
                        className="text-[10px]"
                      >
                        {inv.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="truncate text-[11px] text-secondary-text">
                      {inv.customerName} • Due {inv.dueDate.slice(0, 10)}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums shrink-0">
                    {formatMoney(inv.outstandingMinor, currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <AskAiCfoVoiceOrb
        open={orbOpen}
        onClose={() => setOrbOpen(false)}
        userFirstName={user?.name?.split(" ")[0] || "Founder"}
        businessName={snapshot.business.name}
        currency={currency}
        availableCashMinor={k.availableCashMinor}
        revenueMinor={k.current.totalRevenueMinor}
        expensesMinor={k.current.totalExpensesMinor}
        riskCount={snapshot.risks.length}
        greetingPrefix={greeting}
      />
    </div>
  );
}
