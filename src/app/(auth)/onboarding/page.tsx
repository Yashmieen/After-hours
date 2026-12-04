"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BarChart3, Building2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { apiFetch } from "@/lib/utils/api-client";
import { useToast } from "@/components/ui/toast";
import {
  BUSINESS_TYPE_OPTIONS,
  COUNTRY_OPTIONS,
  INDUSTRY_SERVICE_OPTIONS,
} from "@/lib/constants/business-options";

const onboardingFormSchema = z.object({
  name: z.string().trim().min(2, "Business name is required"),
  businessType: z.string().trim().min(2, "Business type is required"),
  industry: z.string().trim().min(2, "Industry / service type is required"),
  country: z.string().trim().min(2, "Country is required"),
  currency: z.enum(["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD"]),
  financialYearStartMonth: z.number().int().min(1).max(12),
  initialCash: z.string().min(1, "Initial cash balance is required"),
  monthlyRevenueEstimate: z.string().min(1, "Monthly revenue estimate is required"),
  employeeCount: z.number().int().min(0),
});

type OnboardingValues = z.infer<typeof onboardingFormSchema>;

export default function OnboardingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");
  const [customBusinessType, setCustomBusinessType] = React.useState("");
  const [customIndustry, setCustomIndustry] = React.useState("");

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingFormSchema),
    defaultValues: {
      name: "",
      businessType: "Startup / SaaS",
      industry: "Software & IT Services",
      country: "India",
      currency: "INR",
      financialYearStartMonth: 4,
      initialCash: "250000",
      monthlyRevenueEstimate: "400000",
      employeeCount: 5,
    },
  });

  const businessType = useWatch({ control, name: "businessType" });
  const industry = useWatch({ control, name: "industry" });
  const country = useWatch({ control, name: "country" });
  const currency = useWatch({ control, name: "currency" });
  const fyMonth = useWatch({ control, name: "financialYearStartMonth" });

  const onSubmit = async (values: OnboardingValues) => {
    setSubmitting(true);
    setError("");
    try {
      const payload = {
        ...values,
        businessType:
          values.businessType === "Other" && customBusinessType.trim()
            ? customBusinessType.trim()
            : values.businessType,
        industry:
          values.industry === "Other" && customIndustry.trim()
            ? customIndustry.trim()
            : values.industry,
      };
      await apiFetch("/api/business/onboarding", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      toast({
        title: "Workspace configured",
        description: `${values.name} is ready.`,
        variant: "success",
      });
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save business profile"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-border bg-surface">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <BarChart3 className="h-5 w-5" />
          </div>
          <span className="text-sm font-semibold">Personal AI CFO — Setup</span>
        </div>
        <ThemeSwitcher />
      </div>

      <div className="flex flex-1 items-center justify-center p-4 py-10">
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <div className="flex items-center gap-2 text-primary-text text-xs font-semibold uppercase tracking-wider">
              <Building2 className="h-4 w-4" />
              Business Onboarding
            </div>
            <CardTitle className="text-xl">
              Tell your AI CFO about your business
            </CardTitle>
            <CardDescription>
              This configures your base currency, opening cash ledger, financial
              year, and risk baselines. You can update these anytime in Settings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="name">Business Name</Label>
                  <Input
                    id="name"
                    placeholder="e.g. Acme Innovations Pvt Ltd"
                    {...register("name")}
                  />
                  {errors.name && (
                    <p className="text-xs text-danger">{errors.name.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Business Type</Label>
                  <Select
                    value={businessType}
                    onValueChange={(v) => setValue("businessType", v)}
                  >
                    <SelectTrigger aria-label="Business Type">
                      <SelectValue placeholder="Select business type" />
                    </SelectTrigger>
                    <SelectContent>
                      {BUSINESS_TYPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {businessType === "Other" && (
                    <Input
                      className="mt-1.5"
                      placeholder="Specify business type"
                      value={customBusinessType}
                      onChange={(e) => setCustomBusinessType(e.target.value)}
                    />
                  )}
                  {errors.businessType && (
                    <p className="text-xs text-danger">
                      {errors.businessType.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Industry / Service Type</Label>
                  <Select
                    value={industry}
                    onValueChange={(v) => setValue("industry", v)}
                  >
                    <SelectTrigger aria-label="Industry / Service Type">
                      <SelectValue placeholder="Select service type" />
                    </SelectTrigger>
                    <SelectContent>
                      {INDUSTRY_SERVICE_OPTIONS.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {industry === "Other" && (
                    <Input
                      className="mt-1.5"
                      placeholder="Specify industry or service type"
                      value={customIndustry}
                      onChange={(e) => setCustomIndustry(e.target.value)}
                    />
                  )}
                  {errors.industry && (
                    <p className="text-xs text-danger">
                      {errors.industry.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Country</Label>
                  <Select
                    value={country}
                    onValueChange={(v) => {
                      setValue("country", v);
                      const found = COUNTRY_OPTIONS.find((c) => c.name === v);
                      if (found) {
                        setValue("currency", found.defaultCurrency);
                        if (v === "India" || v === "United Kingdom") {
                          setValue("financialYearStartMonth", 4);
                        } else if (v === "Australia") {
                          setValue("financialYearStartMonth", 7);
                        } else {
                          setValue("financialYearStartMonth", 1);
                        }
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Country">
                      <SelectValue placeholder="Select country" />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRY_OPTIONS.map((c) => (
                        <SelectItem key={c.name} value={c.name}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Currency</Label>
                  <Select
                    value={currency}
                    onValueChange={(v) =>
                      setValue("currency", v as OnboardingValues["currency"])
                    }
                  >
                    <SelectTrigger aria-label="Currency">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INR">INR (₹)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                      <SelectItem value="EUR">EUR (€)</SelectItem>
                      <SelectItem value="GBP">GBP (£)</SelectItem>
                      <SelectItem value="SGD">SGD (S$)</SelectItem>
                      <SelectItem value="AUD">AUD (A$)</SelectItem>
                      <SelectItem value="CAD">CAD (C$)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Financial Year Start</Label>
                  <Select
                    value={String(fyMonth)}
                    onValueChange={(v) =>
                      setValue("financialYearStartMonth", Number(v))
                    }
                  >
                    <SelectTrigger aria-label="Financial Year Start">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">January</SelectItem>
                      <SelectItem value="4">April (India / UK)</SelectItem>
                      <SelectItem value="7">July</SelectItem>
                      <SelectItem value="10">October</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="employeeCount">Number of Employees</Label>
                  <Input
                    id="employeeCount"
                    type="number"
                    min={0}
                    {...register("employeeCount", { valueAsNumber: true })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="initialCash">
                    Initial Cash Balance ({currency})
                  </Label>
                  <Input
                    id="initialCash"
                    type="number"
                    step="0.01"
                    min={0}
                    {...register("initialCash")}
                  />
                  {errors.initialCash && (
                    <p className="text-xs text-danger">
                      {errors.initialCash.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="monthlyRevenueEstimate">
                    Monthly Revenue Estimate ({currency})
                  </Label>
                  <Input
                    id="monthlyRevenueEstimate"
                    type="number"
                    step="0.01"
                    min={0}
                    {...register("monthlyRevenueEstimate")}
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <Button type="submit" size="lg" disabled={submitting}>
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? "Saving Profile..." : "Launch AI CFO Dashboard"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
