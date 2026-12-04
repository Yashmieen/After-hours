"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, BrainCircuit, Lightbulb, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney } from "@/lib/utils/money";
import type { KpiComparisonResult } from "@/services/financial-calculation.service";
import type { ExpenseAnalysisResult } from "@/services/expense-analysis.service";
import type { FinancialHealthResult } from "@/services/financial-health.service";

interface InsightsResponse {
  currency: string;
  businessName: string;
  kpis: KpiComparisonResult;
  expenseAnalysis: ExpenseAnalysisResult;
  health: FinancialHealthResult;
  risks: Array<{ title: string; level: string; description: string }>;
  recommendations: Array<{
    id: string;
    title: string;
    description: string;
    impact: string;
    category: string;
    priority: "low" | "medium" | "high";
  }>;
}

export default function InsightsPage() {
  const [data, setData] = React.useState<InsightsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const load = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<InsightsResponse>("/api/insights");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load insights");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  if (loading && !data) return <PageLoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const c = data.currency;
  const k = data.kpis;

  const fiveQuestions = [
    {
      q: "1. What is happening with my money?",
      answer: `Net revenue is ${formatMoney(k.current.totalRevenueMinor, c)}, total expenses are ${formatMoney(k.current.totalExpensesMinor, c)}, and net profit is ${formatMoney(k.current.netProfitMinor, c)} (${k.current.profitMarginPct}% margin). Available cash stands at ${formatMoney(k.availableCashMinor, c)}.`,
      link: "/dashboard",
      cta: "View Dashboard",
    },
    {
      q: "2. Why is it happening?",
      answer:
        data.expenseAnalysis.narrativeInsights.join(" ") ||
        "Record more monthly expense data to compare cost shifts.",
      link: "/expenses",
      cta: "Inspect Expenses",
    },
    {
      q: "3. What might happen in the future?",
      answer:
        "Deterministic 7-day and 30-day cash forecasts model your historical cash velocity alongside scheduled payroll, rent, and due invoices.",
      link: "/forecast",
      cta: "Open Forecast",
    },
    {
      q: "4. What financial risks should I watch?",
      answer:
        data.risks.length > 0
          ? `${data.risks.length} active alert(s): ${data.risks.map((r) => r.title).join("; ")}.`
          : "No active risk alerts triggered against your configured thresholds.",
      link: "/risks",
      cta: "Review Risks",
    },
    {
      q: "5. What actions can improve my business?",
      answer:
        data.recommendations[0]?.description ||
        "Run pricing optimization or What-If scenarios to test growth levers.",
      link: "/assistant",
      cta: "Ask AI CFO",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            Executive AI Insights
          </h2>
          <p className="text-sm text-secondary-text">
            Answers the 5 core CFO questions for {data.businessName} using live
            calculated records.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/assistant">
            <Sparkles className="h-4 w-4" />
            Open AI CFO Assistant
          </Link>
        </Button>
      </div>

      {/* 5 Core Questions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {fiveQuestions.map((item) => (
          <Card key={item.q} className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-primary-text">
                {item.q}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
              <p className="text-xs text-foreground/90 leading-relaxed">
                {item.answer}
              </p>
              <Button variant="ghost" size="sm" className="w-fit px-0 text-primary-text" asChild>
                <Link href={item.link}>
                  {item.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Prioritized Recommendations */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-primary-text" />
            Prioritized CFO Recommendations
          </CardTitle>
          <CardDescription>
            Every recommendation links directly to calculated business gaps
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.recommendations.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border bg-background p-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-primary-text shrink-0" />
                  <p className="text-sm font-semibold">{rec.title}</p>
                  <Badge
                    variant={rec.priority === "high" ? "danger" : "default"}
                    className="text-[10px] uppercase"
                  >
                    {rec.priority}
                  </Badge>
                </div>
                <p className="text-xs text-secondary-text">{rec.description}</p>
              </div>
              <Badge variant="success" className="w-fit shrink-0">
                {rec.impact}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
