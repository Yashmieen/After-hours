"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeIndianRupee,
  BarChart3,
  Bot,
  CheckCircle2,
  FlaskConical,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";

const CAPABILITIES = [
  {
    icon: Activity,
    title: "7 & 30-Day Cash Flow Forecasting",
    description:
      "Deterministic projections blending historical patterns, weekly seasonality, open invoices, and recurring commitments.",
  },
  {
    icon: AlertTriangle,
    title: "Real-Time Financial Risk Alerts",
    description:
      "Automatically detects expense spikes, revenue dips, overdue invoices, and upcoming liquidity shortfalls.",
  },
  {
    icon: BadgeIndianRupee,
    title: "AI Pricing & Margin Advisor",
    description:
      "Compute gross margin, markup, and break-even units per SKU and test selling price scenarios safely.",
  },
  {
    icon: Bot,
    title: "Grounded AI CFO Assistant",
    description:
      "Ask plain-English questions backed strictly by verified MongoDB ledger calculations — never fabricated figures.",
  },
  {
    icon: FlaskConical,
    title: "What-If Financial Simulator",
    description:
      "Stress-test hiring plans, rent increases, sales drops, or pricing changes without touching live books.",
  },
  {
    icon: HeartPulse,
    title: "0–100 Financial Health Score",
    description:
      "Transparent breakdown across profitability, cash runway, expense discipline, revenue consistency, and receivables.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight">
                Personal AI CFO
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeSwitcher />
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/signup">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-6">
              <Badge variant="default" className="px-3 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Predict. Analyze. Recommend. Grow.
              </Badge>

              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.12]">
                Your Business. Your Money.{" "}
                <span className="text-primary-text">Your AI CFO.</span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-secondary-text leading-relaxed">
                Move beyond backward-looking bookkeeping. Personal AI CFO turns
                your transactions, invoices, and product costs into forward-looking
                cash forecasts, risk alerts, pricing intelligence, and boardroom-grade
                decisions.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Button size="lg" asChild>
                  <Link href="/signup">
                    Create Business Account
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/login">Sign in to Workspace</Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-secondary-text">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  Deterministic integer-safe calculations
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-primary-text" />
                  Business-isolated MongoDB persistence
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4 text-info" />
                  Works with or without external AI keys
                </span>
              </div>
            </div>

            {/* Executive Preview Card */}
            <div className="lg:col-span-5">
              <Card className="border-border bg-surface shadow-lg overflow-hidden">
                <div className="border-b border-border bg-muted/50 px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-secondary-text">
                      Virtual CFO Snapshot
                    </p>
                    <p className="text-sm font-semibold">
                      5 Core Questions Answered
                    </p>
                  </div>
                  <Badge variant="success">Live Engine</Badge>
                </div>
                <CardContent className="p-5 space-y-3.5">
                  {[
                    {
                      q: "1. What is happening with my money?",
                      a: "Real-time P&L, cash balance, and receivables velocity.",
                    },
                    {
                      q: "2. Why is it happening?",
                      a: "MoM expense spike attribution & product margin breakdown.",
                    },
                    {
                      q: "3. What might happen in the future?",
                      a: "7 & 30-day deterministic cash forecasts with confidence notes.",
                    },
                    {
                      q: "4. What financial risks should I watch?",
                      a: "Automated alerts for overdue invoices & runway dips.",
                    },
                    {
                      q: "5. What actions can improve my business?",
                      a: "SKU repricing & interactive What-If scenario testing.",
                    },
                  ].map((item) => (
                    <div
                      key={item.q}
                      className="rounded-lg border border-border bg-background p-3"
                    >
                      <p className="text-xs font-semibold text-foreground">
                        {item.q}
                      </p>
                      <p className="mt-0.5 text-xs text-secondary-text">
                        {item.a}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section className="border-t border-border bg-surface/60 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl font-semibold tracking-tight">
                Complete Financial Intelligence Suite
              </h2>
              <p className="mt-2 text-sm text-secondary-text">
                Every module connects to your live MongoDB ledger, invoices, and
                cost structure — zero mock metrics.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <Card key={cap.title} className="bg-surface">
                    <CardContent className="p-5 space-y-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/25 bg-primary-soft text-primary-text">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-semibold">{cap.title}</h3>
                      <p className="text-sm text-secondary-text leading-relaxed">
                        {cap.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6 text-xs text-secondary-text">
          <p>Personal AI CFO — Your Business. Your Money. Your AI CFO.</p>
          <p>Predict. Analyze. Recommend. Grow.</p>
        </div>
      </footer>
    </div>
  );
}
