"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, RotateCcw, Settings, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney } from "@/lib/utils/money";
import { useToast } from "@/components/ui/toast";

interface RiskAlertItem {
  id: string;
  alertKey: string;
  title: string;
  description: string;
  level: "low" | "medium" | "high";
  category: string;
  supportingData: Record<string, unknown>;
  detectedAt: string;
  recommendedAction: string;
  resolved: boolean;
  resolvedAt: string | null;
}

interface RisksApiResponse {
  currency: string;
  thresholds: {
    lowCashThresholdMinor: number;
    expenseSpikeThresholdPct: number;
    revenueDropThresholdPct: number;
  };
  alerts: RiskAlertItem[];
}

export default function RisksPage() {
  const { toast } = useToast();
  const [data, setData] = React.useState<RisksApiResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const loadRisks = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<RisksApiResponse>("/api/risks");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load risk alerts");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadRisks();
    }, 0);
    return () => clearTimeout(t);
  }, [loadRisks]);

  const toggleResolved = async (alert: RiskAlertItem) => {
    try {
      await apiFetch(`/api/risks/${alert.id}`, {
        method: "PATCH",
        body: JSON.stringify({ resolved: !alert.resolved }),
      });
      toast({
        title: alert.resolved ? "Alert reopened" : "Risk marked as resolved",
        variant: "success",
      });
      await loadRisks();
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update alert",
        variant: "error",
      });
    }
  };

  if (loading && !data) return <PageLoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorState message={error} onRetry={loadRisks} />;
  if (!data) return null;

  const activeAlerts = data.alerts.filter((a) => !a.resolved);
  const resolvedAlerts = data.alerts.filter((a) => a.resolved);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            Financial Risk Intelligence
          </h2>
          <p className="text-sm text-secondary-text">
            Automated risk evaluation across cash liquidity, expense spikes,
            revenue drops, overdue invoices, and forecast shortfalls.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/settings">
            <Settings className="h-4 w-4" />
            Configure Thresholds
          </Link>
        </Button>
      </div>

      {/* Active Thresholds Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-secondary-text">Low Cash Alert Floor</p>
            <p className="mt-1 text-base font-semibold tabular-nums">
              {formatMoney(data.thresholds.lowCashThresholdMinor, data.currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-secondary-text">Expense Spike Threshold</p>
            <p className="mt-1 text-base font-semibold tabular-nums">
              +{data.thresholds.expenseSpikeThresholdPct}% MoM
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-secondary-text">Revenue Drop Threshold</p>
            <p className="mt-1 text-base font-semibold tabular-nums">
              -{data.thresholds.revenueDropThresholdPct}% MoM
            </p>
          </CardContent>
        </Card>
      </div>

      {data.alerts.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No risk conditions detected"
          description="Your business metrics currently satisfy all liquidity, expense, and receivables safety thresholds."
        />
      ) : (
        <div className="space-y-4">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-secondary-text">
              Active Risk Alerts ({activeAlerts.length})
            </h3>
            {activeAlerts.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center text-sm text-secondary-text">
                  All detected risks have been marked resolved.
                </CardContent>
              </Card>
            ) : (
              activeAlerts.map((alert) => (
                <Card key={alert.id} className="border-l-4 border-l-warning">
                  <CardHeader className="pb-2 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertTriangle
                          className={`h-4 w-4 ${
                            alert.level === "high" ? "text-danger" : "text-warning"
                          }`}
                        />
                        <CardTitle className="text-base">{alert.title}</CardTitle>
                        <Badge
                          variant={
                            alert.level === "high"
                              ? "danger"
                              : alert.level === "medium"
                              ? "warning"
                              : "info"
                          }
                          className="uppercase text-[10px]"
                        >
                          {alert.level} risk
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {alert.category}
                        </Badge>
                      </div>
                      <CardDescription>
                        Detected on {alert.detectedAt.slice(0, 10)}
                      </CardDescription>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleResolved(alert)}
                    >
                      <CheckCircle2 className="h-4 w-4 text-success" />
                      Mark Resolved
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p className="text-foreground/90">{alert.description}</p>
                    <div className="rounded-lg border border-border bg-background p-3 text-xs">
                      <span className="font-semibold text-primary-text">
                        Recommended Action:{" "}
                      </span>
                      <span className="text-foreground">
                        {alert.recommendedAction}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>

          {resolvedAlerts.length > 0 && (
            <div className="space-y-3 pt-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-secondary-text">
                Resolved ({resolvedAlerts.length})
              </h3>
              {resolvedAlerts.map((alert) => (
                <Card key={alert.id} className="opacity-75">
                  <CardContent className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4">
                    <div>
                      <p className="text-sm font-medium line-through">
                        {alert.title}
                      </p>
                      <p className="text-xs text-secondary-text">
                        Resolved{" "}
                        {alert.resolvedAt ? alert.resolvedAt.slice(0, 10) : ""}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => toggleResolved(alert)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
