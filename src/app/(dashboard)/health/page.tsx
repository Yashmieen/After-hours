"use client";

import * as React from "react";
import { CheckCircle2, HeartPulse, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { cn } from "@/lib/utils/cn";
import type { FinancialHealthResult } from "@/services/financial-health.service";

export default function HealthPage() {
  const [data, setData] = React.useState<FinancialHealthResult | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const load = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<FinancialHealthResult>("/api/dashboard/health");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to compute health score");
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">
          Business Financial Health Score
        </h2>
        <p className="text-sm text-secondary-text">
          Deterministic 0–100 evaluation across profitability, liquidity, expense
          discipline, revenue consistency, and receivables health.
        </p>
      </div>

      <Card>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-primary-text" />
              <span className="text-sm font-semibold text-secondary-text">
                Composite Health Indicator
              </span>
            </div>
            {data.hasEnoughData ? (
              <div className="flex items-baseline gap-3">
                <span className="text-5xl font-bold tabular-nums text-primary-text">
                  {data.overallScore}
                </span>
                <span className="text-lg text-secondary-text">/ 100</span>
                <Badge
                  variant={
                    (data.overallScore ?? 0) >= 75
                      ? "success"
                      : (data.overallScore ?? 0) >= 55
                      ? "warning"
                      : "danger"
                  }
                >
                  {data.statusLabel}
                </Badge>
              </div>
            ) : (
              <p className="text-2xl font-semibold">Not enough data</p>
            )}
          </div>

          <div className="max-w-md rounded-xl border border-border bg-background p-3.5 text-xs text-secondary-text flex items-start gap-2">
            <Info className="h-4 w-4 text-info shrink-0 mt-0.5" />
            <span>{data.disclaimer}</span>
          </div>
        </CardContent>
      </Card>

      {data.hasEnoughData && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.components.map((comp) => {
            const pct = Math.round((comp.score / comp.maxScore) * 100);
            return (
              <Card key={comp.key}>
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <CardTitle className="text-base">{comp.name}</CardTitle>
                  <Badge
                    variant={
                      comp.status === "strong"
                        ? "success"
                        : comp.status === "fair"
                        ? "warning"
                        : "danger"
                    }
                    className="capitalize"
                  >
                    {comp.status}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-bold tabular-nums">
                      {comp.score}
                      <span className="text-sm font-normal text-secondary-text">
                        {" "}
                        / {comp.maxScore}
                      </span>
                    </span>
                    <span className="text-xs text-secondary-text">{pct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        comp.status === "strong"
                          ? "bg-success"
                          : comp.status === "fair"
                          ? "bg-warning"
                          : "bg-danger"
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-xs text-secondary-text">{comp.reason}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Improvement Recommendations</CardTitle>
          <CardDescription>Targeted steps to strengthen your score</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {data.recommendations.map((rec, i) => (
            <div
              key={i}
              className="flex items-start gap-2.5 rounded-lg border border-border bg-background p-3 text-sm"
            >
              <CheckCircle2 className="h-4 w-4 text-primary-text shrink-0 mt-0.5" />
              <span>{rec}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
