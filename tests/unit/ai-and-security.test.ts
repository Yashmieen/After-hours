// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { subDays } from "date-fns";
import { verifySessionToken } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/utils/rate-limit";
import { transactionCreateSchema } from "@/lib/validations/schemas";
import {
  answerCFOQuestion,
  detectCFOIntent,
  isFinancialDomainQuestion,
} from "@/services/ai-cfo-assistant.service";
import { parseTransactionDeterministically } from "@/services/voice-transaction-parser.service";
import { stripMarkdownForSpeech } from "@/hooks/use-voice-assistant";
import { normalizeFinancialTranscript } from "@/lib/utils/voice-autocorrect";
import { evaluateFinancialRisks } from "@/services/risk-detection.service";
import { analyzeExpenses } from "@/services/expense-analysis.service";
import type { BusinessFinancialSnapshot } from "@/services/business-snapshot.service";

function makeMockSnapshot(): BusinessFinancialSnapshot {
  return {
    business: {
      id: "biz1",
      name: "Audit Corp",
      businessType: "SaaS",
      industry: "Tech",
      country: "India",
      currency: "INR",
      initialCashMinor: 50000000,
      employeeCount: 10,
    },
    settings: {
      lowCashThresholdMinor: 10000000,
      expenseSpikeThresholdPct: 15,
      revenueDropThresholdPct: 15,
      taxRateDefaultBps: 1800,
      notificationsEnabled: true,
      aiProvider: "auto",
      aiModel: "gemini-3.5-flash-lite",
    },
    window: {
      start: new Date("2026-12-01"),
      end: new Date("2026-12-31"),
      prevStart: new Date("2026-11-01"),
      prevEnd: new Date("2026-11-30"),
      label: "This month",
    },
    kpis: {
      current: {
        totalRevenueMinor: 42000000,
        grossRevenueMinor: 42000000,
        refundsMinor: 0,
        totalExpensesMinor: 18000000,
        cogsMinor: 2000000,
        grossProfitMinor: 40000000,
        netProfitMinor: 24000000,
        profitMarginPct: 57.1,
        grossMarginPct: 95.2,
        cashInflowsMinor: 42000000,
        cashOutflowsMinor: 18000000,
        netCashFlowMinor: 24000000,
      },
      previous: {
        totalRevenueMinor: 35000000,
        grossRevenueMinor: 35000000,
        refundsMinor: 0,
        totalExpensesMinor: 15000000,
        cogsMinor: 2000000,
        grossProfitMinor: 33000000,
        netProfitMinor: 20000000,
        profitMarginPct: 57.1,
        grossMarginPct: 94.3,
        cashInflowsMinor: 35000000,
        cashOutflowsMinor: 15000000,
        netCashFlowMinor: 20000000,
      },
      availableCashMinor: 74000000,
      previousCashMinor: 50000000,
      outstandingReceivablesMinor: 5000000,
      overdueReceivablesMinor: 2000000,
      overdueCount: 1,
      changes: {
        revenuePct: 20,
        expensesPct: 20,
        netProfitPct: 20,
        cashPct: 48,
        marginDeltaPts: 0,
      },
    },
    expenseAnalysis: {
      currentMonthTotalMinor: 18000000,
      previousMonthTotalMinor: 15000000,
      monthOverMonthPct: 20,
      categoryComparisons: [
        {
          category: "Marketing",
          currentMonthMinor: 8000000,
          previousMonthMinor: 4000000,
          changePct: 100,
          sharePct: 44.4,
          isUnusualSpike: true,
        },
      ],
      unusualExpenses: [],
      narrativeInsights: ["Marketing spending increased 100% compared with the previous month."],
    },
    forecast7: {
      horizonDays: 7,
      openingCashMinor: 74000000,
      projectedClosingMinor: 76000000,
      totalExpectedInflowMinor: 5000000,
      totalExpectedOutflowMinor: 3000000,
      netProjectedChangeMinor: 2000000,
      shortfallDetected: false,
      sufficientHistory: true,
      confidenceLevel: "good",
      confidenceNote: "Good history",
      upcomingInflows: [],
      upcomingOutflows: [],
      points: [],
    },
    forecast30: {
      horizonDays: 30,
      openingCashMinor: 74000000,
      projectedClosingMinor: 80000000,
      totalExpectedInflowMinor: 15000000,
      totalExpectedOutflowMinor: 9000000,
      netProjectedChangeMinor: 6000000,
      shortfallDetected: false,
      sufficientHistory: true,
      confidenceLevel: "good",
      confidenceNote: "Good history",
      upcomingInflows: [],
      upcomingOutflows: [],
      points: [],
    },
    risks: [],
    pricing: [],
    health: {
      hasEnoughData: true,
      overallScore: 84,
      statusLabel: "Healthy",
      components: [],
      recommendations: [],
      disclaimer: "Indicator only",
    },
    recommendations: [],
    revenueBreakdown: [],
    expenseBreakdown: [],
    trends: [],
    recentTransactions: [],
    outstandingInvoices: [],
    topProducts: [],
    upcomingPayments: [],
  };
}

describe("Security, Auth, AI Fallback, and Anomaly Detection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_AI_API_KEY;
  });

  it("rejects expired JWT session tokens", async () => {
    const secret = Uint8Array.from(
      Buffer.from("dev-personal-ai-cfo-secret-key-change-in-production-2026", "utf8")
    );
    const expiredToken = await new SignJWT({
      userId: "u1",
      email: "a@b.com",
      name: "A",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
      .sign(secret);

    expect(await verifySessionToken(expiredToken)).toBeNull();
  });

  it("enforces rate limiting buckets accurately", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });

  it("rejects dangerous attachment URLs and invalid transaction amounts", () => {
    const badUrl = transactionCreateSchema.safeParse({
      type: "expense",
      amount: "100",
      category: "Software",
      description: "Test",
      date: "2026-12-01",
      paymentMethod: "card",
      attachmentUrl: "javascript:alert(1)",
    });
    expect(badUrl.success).toBe(false);

    const zeroAmt = transactionCreateSchema.safeParse({
      type: "expense",
      amount: "0",
      category: "Software",
      description: "Test",
      date: "2026-12-01",
      paymentMethod: "card",
    });
    expect(zeroAmt.success).toBe(false);
  });

  it("uses deterministic grounded figures when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_AI_API_KEY;
    const reply = await answerCFOQuestion({
      question: "How much profit did I make this month?",
      snapshot: makeMockSnapshot(),
      history: [],
    });
    expect(reply.mode).toBe("deterministic");
    expect(reply.content).toContain("2,40,000.00");
    expect(reply.structuredFacts.length).toBeGreaterThan(0);
  });

  it("calls Google Gemini generateContent with x-goog-api-key and parses structured JSON", async () => {
    process.env.GEMINI_API_KEY = "gemini-test-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    answer: "Your verified net profit this month is ₹2,40,000.00 (57.1% margin).",
                    keyObservations: ["Revenue grew 20% vs prior period."],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const reply = await answerCFOQuestion({
      question: "How much profit did I make this month?",
      snapshot: makeMockSnapshot(),
      history: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toContain("generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(calledInit.headers["x-goog-api-key"]).toBe("gemini-test-key");
    expect(reply.mode).toBe("llm");
    expect(reply.content).toContain("2,40,000.00");
    expect(reply.content).toContain("Key Takeaways");
  });

  it("falls back safely to deterministic engine when Google Gemini returns invalid output", async () => {
    process.env.GEMINI_API_KEY = "gemini-test-invalid-response";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: "NOT VALID JSON HALLUCINATION 9999999" }],
              },
            },
          ],
        }),
      })
    );

    const reply = await answerCFOQuestion({
      question: "How much profit did I make this month?",
      snapshot: makeMockSnapshot(),
      history: [],
    });

    expect(reply.mode).toBe("deterministic");
    expect(reply.content).toContain("Deterministic Fallback");
    expect(reply.content).toContain("2,40,000.00");
    expect(reply.content).not.toContain("9999999");
  });

  it("detects revenue decline and expense anomalies deterministically", () => {
    const ref = new Date("2026-12-15T10:00:00Z");
    const txs = [
      // Previous month (Nov): high revenue, lower marketing
      { type: "income" as const, amountMinor: 500000, category: "Sales", description: "Nov", date: new Date("2026-11-10T10:00:00Z") },
      { type: "expense" as const, amountMinor: 100000, category: "Marketing", description: "Nov Ads", date: new Date("2026-11-12T10:00:00Z") },
      // Current month (Dec): lower revenue (-40%), double marketing (+100%)
      { type: "income" as const, amountMinor: 300000, category: "Sales", description: "Dec", date: new Date("2026-12-05T10:00:00Z") },
      { type: "expense" as const, amountMinor: 200000, category: "Marketing", description: "Dec Ads", date: new Date("2026-12-06T10:00:00Z") },
      { type: "expense" as const, amountMinor: 20000, category: "Software", description: "SaaS", date: subDays(ref, 1) },
    ];

    const exp = analyzeExpenses(txs, 15, ref);
    expect(exp.monthOverMonthPct).toBe(120);

    const risks = evaluateFinancialRisks({
      initialCashMinor: 1000000,
      transactions: txs,
      recurring: [],
      invoices: [],
      thresholds: {
        lowCashThresholdMinor: 100000,
        expenseSpikeThresholdPct: 15,
        revenueDropThresholdPct: 15,
      },
      referenceDate: ref,
    });
    const keys = risks.map((r) => r.alertKey);
    expect(keys).toContain("declining_revenue");
    expect(keys).toContain("increasing_operating_expenses");
  });

  it("parses spoken transactions deterministically without inventing missing amounts", () => {
    const ref = new Date("2026-12-03T10:00:00Z");
    const expense = parseTransactionDeterministically({
      transcript: "Paid 12,500 for AWS hosting via UPI today",
      referenceDate: ref,
    });
    expect(expense.type).toBe("expense");
    expect(expense.amount).toBe("12500.00");
    expect(expense.category).toBe("Software");
    expect(expense.paymentMethod).toBe("upi");
    expect(expense.warnings).toHaveLength(0);

    const income = parseTransactionDeterministically({
      transcript: "Received 1.5 lakh for Consulting Services monthly",
      referenceDate: ref,
    });
    expect(income.type).toBe("income");
    expect(income.amount).toBe("150000.00");
    expect(income.category).toBe("Consulting Services");
    expect(income.recurring).toEqual({ enabled: true, frequency: "monthly" });

    const missingAmt = parseTransactionDeterministically({
      transcript: "Paid office electricity bill via bank transfer",
      referenceDate: ref,
    });
    expect(missingAmt.amount).toBe("");
    expect(missingAmt.warnings.length).toBeGreaterThan(0);
  });

  it("strictly guards AI CFO scope and supports transactions & advice intents", async () => {
    expect(isFinancialDomainQuestion("who is he?")).toBe(false);
    expect(isFinancialDomainQuestion("tell me a joke")).toBe(false);
    expect(detectCFOIntent("who is he?")).toBe("off_topic");
    expect(detectCFOIntent("summarize my recent transactions")).toBe("recent_transactions");
    expect(detectCFOIntent("give me strategic CFO advice")).toBe("cfo_advice");

    process.env.GEMINI_API_KEY = "should-not-call-for-offtopic";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const offTopicReply = await answerCFOQuestion({
      question: "who is he?",
      snapshot: makeMockSnapshot(),
      history: [],
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(offTopicReply.intent).toBe("off_topic");
    expect(offTopicReply.content).toContain("Personal AI CFO");
    expect(offTopicReply.content).toContain("exclusively on your company's financial performance");

    const adviceReply = await answerCFOQuestion({
      question: "Give me strategic CFO advice",
      snapshot: makeMockSnapshot(),
      history: [],
    });
    expect(adviceReply.intent).toBe("cfo_advice");
  });

  it("pronounces zero amounts and currencies naturally for speech output", () => {
    expect(stripMarkdownForSpeech("Income is ₹0.00 and margin is 0%.")).toBe(
      "Income is zero rupees and margin is zero percent."
    );
    expect(stripMarkdownForSpeech("Cash is ₹2,50,000.00 and balance is 00.00")).toBe(
      "Cash is 2 lakh 50 thousand rupees and balance is zero"
    );
    expect(stripMarkdownForSpeech("Date 2026-12-03 paid $0.00")).toBe(
      "Date 2026-12-03 paid zero dollars"
    );
  });

  it("auto-corrects spoken speech-to-text typos based on financial scenario", () => {
    expect(
      normalizeFinancialTranscript(
        "Paid 12,500 for awas hosting via upa",
        "transaction"
      )
    ).toBe("Paid 12,500 for AWS hosting via UPI");

    expect(
      normalizeFinancialTranscript("Received 2 lack via cache", "transaction")
    ).toBe("Received 2 lakh via cash");

    expect(
      normalizeFinancialTranscript(
        "What is my net prophet and cache balance?",
        "cfo"
      )
    ).toBe("What is my net profit and cash balance?");

    const parsed = parseTransactionDeterministically({
      transcript: "Paid 12,500 for awas hosting via upa",
    });
    expect(parsed.paymentMethod).toBe("upi");
    expect(parsed.category).toBe("Software");
    expect(parsed.description).toContain("UPI");
    expect(parsed.description).toContain("AWS");

    expect(detectCFOIntent("What is my net prophet?")).toBe("profit_overview");
    expect(detectCFOIntent("What is my cache balance?")).toBe("cash_forecast");
  });
});
