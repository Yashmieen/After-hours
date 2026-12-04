"use client";

import * as React from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { apiFetch } from "@/lib/utils/api-client";
import { minorToMajor, parseDecimalToMinor } from "@/lib/utils/money";
import { useToast } from "@/components/ui/toast";
import { useAppSession } from "@/hooks/use-session";
import {
  BUSINESS_TYPE_OPTIONS,
  COUNTRY_OPTIONS,
  INDUSTRY_SERVICE_OPTIONS,
} from "@/lib/constants/business-options";

interface SettingsPayload {
  profile: { id: string; name: string; email: string };
  business: {
    id: string;
    name: string;
    businessType: string;
    industry: string;
    country: string;
    currency: string;
    financialYearStartMonth: number;
    initialCashMinor: number;
    monthlyRevenueEstimateMinor: number;
    employeeCount: number;
  };
  settings: {
    taxRateDefaultBps: number;
    lowCashThresholdMinor: number;
    expenseSpikeThresholdPct: number;
    revenueDropThresholdPct: number;
    overdueReminderDays: number;
    notificationsEnabled: boolean;
    emailAlertsEnabled: boolean;
    aiProvider: "auto" | "gemini" | "deterministic";
    aiModel: string;
  };
  aiServerKeyConfigured: boolean;
}

export function SettingsView({ profileFocus = false }: { profileFocus?: boolean }) {
  const { toast } = useToast();
  const { refreshSession } = useAppSession();
  const [data, setData] = React.useState<SettingsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Editable fields
  const [userName, setUserName] = React.useState("");
  const [bizName, setBizName] = React.useState("");
  const [bizType, setBizType] = React.useState("");
  const [industry, setIndustry] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [currency, setCurrency] = React.useState("INR");
  const [fyMonth, setFyMonth] = React.useState(4);
  const [initialCash, setInitialCash] = React.useState("0");
  const [employees, setEmployees] = React.useState(1);

  const [taxPct, setTaxPct] = React.useState("18");
  const [lowCash, setLowCash] = React.useState("20000");
  const [expSpike, setExpSpike] = React.useState(15);
  const [revDrop, setRevDrop] = React.useState(15);
  const [notifsEnabled, setNotifsEnabled] = React.useState(true);
  const [aiProvider, setAiProvider] = React.useState<"auto" | "gemini" | "deterministic">("auto");
  const [aiModel, setAiModel] = React.useState("gemini-3.5-flash-lite");

  const loadSettings = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<SettingsPayload>("/api/settings");
      setData(res);
      setUserName(res.profile.name);
      setBizName(res.business.name);
      setBizType(res.business.businessType);
      setIndustry(res.business.industry);
      setCountry(res.business.country);
      setCurrency(res.business.currency);
      setFyMonth(res.business.financialYearStartMonth);
      setInitialCash(String(minorToMajor(res.business.initialCashMinor)));
      setEmployees(res.business.employeeCount);
      setTaxPct(String(res.settings.taxRateDefaultBps / 100));
      setLowCash(String(minorToMajor(res.settings.lowCashThresholdMinor)));
      setExpSpike(res.settings.expenseSpikeThresholdPct);
      setRevDrop(res.settings.revenueDropThresholdPct);
      setNotifsEnabled(res.settings.notificationsEnabled);
      setAiProvider(res.settings.aiProvider);
      setAiModel(res.settings.aiModel);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          profile: { name: userName },
          business: {
            name: bizName,
            businessType: bizType,
            industry,
            country,
            currency,
            financialYearStartMonth: Number(fyMonth),
            initialCashMinor: parseDecimalToMinor(initialCash),
            employeeCount: Number(employees),
          },
          settings: {
            taxRateDefaultBps: Math.round((Number(taxPct) || 0) * 100),
            lowCashThresholdMinor: parseDecimalToMinor(lowCash),
            expenseSpikeThresholdPct: Number(expSpike),
            revenueDropThresholdPct: Number(revDrop),
            notificationsEnabled: notifsEnabled,
            aiProvider,
            aiModel,
          },
        }),
      });
      await refreshSession();
      toast({ title: "Settings saved", variant: "success" });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Unable to update settings",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <PageLoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorState message={error} onRetry={loadSettings} />;
  if (!data) return null;

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {profileFocus ? "Business Profile" : "Settings & Preferences"}
          </h2>
          <p className="text-sm text-secondary-text">
            Configure business metadata, financial alert thresholds, AI engine mode,
            and appearance.
          </p>
        </div>
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      {/* Business & Profile Card */}
      <Card>
        <CardHeader>
          <CardTitle>Business & Owner Profile</CardTitle>
          <CardDescription>
            Core entity configuration for ledger currency and opening cash
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Your Name</Label>
            <Input value={userName} onChange={(e) => setUserName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Account Email</Label>
            <Input value={data.profile.email} disabled />
          </div>
          <div className="space-y-1.5">
            <Label>Business Name</Label>
            <Input value={bizName} onChange={(e) => setBizName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Business Type</Label>
            <select
              value={bizType}
              onChange={(e) => setBizType(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
              required
            >
              {!BUSINESS_TYPE_OPTIONS.includes(bizType as (typeof BUSINESS_TYPE_OPTIONS)[number]) && bizType && (
                <option value={bizType}>{bizType}</option>
              )}
              {BUSINESS_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Industry / Service Type</Label>
            <select
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
              required
            >
              {!INDUSTRY_SERVICE_OPTIONS.includes(industry as (typeof INDUSTRY_SERVICE_OPTIONS)[number]) && industry && (
                <option value={industry}>{industry}</option>
              )}
              {INDUSTRY_SERVICE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Country</Label>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
              required
            >
              {!COUNTRY_OPTIONS.some((c) => c.name === country) && country && (
                <option value={country}>{country}</option>
              )}
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Currency</Label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="SGD">SGD (S$)</option>
              <option value="AUD">AUD (A$)</option>
              <option value="CAD">CAD (C$)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Financial Year Start Month</Label>
            <select
              value={fyMonth}
              onChange={(e) => setFyMonth(Number(e.target.value))}
              className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
            >
              <option value={1}>January</option>
              <option value={4}>April</option>
              <option value={7}>July</option>
              <option value={10}>October</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Opening Cash Balance ({currency})</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={initialCash}
              onChange={(e) => setInitialCash(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Employees</Label>
            <Input
              type="number"
              min="0"
              value={employees}
              onChange={(e) => setEmployees(Number(e.target.value) || 0)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Thresholds, Notifications & AI */}
      {!profileFocus && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Financial Thresholds & Tax</CardTitle>
              <CardDescription>
                Triggers for automated Risk Detection and Notification Center
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Low Cash Alert Threshold ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={lowCash}
                  onChange={(e) => setLowCash(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default Tax Rate (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  value={taxPct}
                  onChange={(e) => setTaxPct(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Expense Spike Alert (% MoM)</Label>
                <Input
                  type="number"
                  min="1"
                  max="200"
                  value={expSpike}
                  onChange={(e) => setExpSpike(Number(e.target.value) || 15)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Revenue Drop Alert (% MoM)</Label>
                <Input
                  type="number"
                  min="1"
                  max="99"
                  value={revDrop}
                  onChange={(e) => setRevDrop(Number(e.target.value) || 15)}
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-border bg-background p-3">
                <div>
                  <p className="text-sm font-medium">In-App Risk Notifications</p>
                  <p className="text-xs text-secondary-text">
                    Surface overdue invoices, low cash, and spike alerts in Notification Center
                  </p>
                </div>
                <Switch checked={notifsEnabled} onCheckedChange={setNotifsEnabled} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>AI Provider & Theme</CardTitle>
                  <CardDescription>
                    Control assistant explanation mode and interface theme
                  </CardDescription>
                </div>
                <Badge variant={data.aiServerKeyConfigured ? "success" : "secondary"}>
                  {data.aiServerKeyConfigured
                    ? "Google Gemini Key Configured"
                    : "Deterministic Local Mode"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>AI Assistant Mode</Label>
                  <select
                    value={aiProvider}
                    onChange={(e) =>
                      setAiProvider(
                        e.target.value as "auto" | "gemini" | "deterministic"
                      )
                    }
                    className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                  >
                    <option value="auto">Auto (Google Gemini if key set, else Deterministic)</option>
                    <option value="deterministic">Deterministic Local Only</option>
                    <option value="gemini">Google Gemini AI</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Google Gemini Model</Label>
                  <select
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                  >
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Recommended)</option>
                    <option value="gemini-flash-latest">gemini-flash-latest</option>
                    <option value="gemini-pro-latest">gemini-pro-latest</option>
                    <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                <div>
                  <p className="text-sm font-medium">Theme Appearance</p>
                  <p className="text-xs text-secondary-text">
                    Switch between Light, Dark, and System themes
                  </p>
                </div>
                <ThemeSwitcher />
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </form>
  );
}
