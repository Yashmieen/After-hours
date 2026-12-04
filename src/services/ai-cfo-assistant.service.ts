import { z } from "zod";
import { formatMoney } from "@/lib/utils/money";
import { normalizeFinancialTranscript } from "@/lib/utils/voice-autocorrect";
import type { BusinessFinancialSnapshot } from "@/services/business-snapshot.service";

export interface AssistantFact {
  label: string;
  value: string;
}

export interface AssistantReplyResult {
  content: string;
  structuredFacts: AssistantFact[];
  sourceReferences: string[];
  mode: "llm" | "deterministic";
  intent: string;
}

const llmJsonSchema = z.object({
  answer: z.string().min(10),
  keyObservations: z.array(z.string()).max(5).optional(),
});

export type AssistantIntent =
  | "profit_overview"
  | "expense_drivers"
  | "pricing_margin"
  | "affordability_check"
  | "risk_summary"
  | "cash_forecast"
  | "receivables"
  | "recent_transactions"
  | "cfo_advice"
  | "off_topic"
  | "general_position";

const FINANCIAL_DOMAIN_KEYWORDS = [
  "revenue",
  "income",
  "sales",
  "profit",
  "margin",
  "loss",
  "expense",
  "expenses",
  "cost",
  "costs",
  "spend",
  "spending",
  "spent",
  "cash",
  "balance",
  "forecast",
  "runway",
  "shortage",
  "shortfall",
  "risk",
  "risks",
  "alert",
  "alerts",
  "danger",
  "invoice",
  "invoices",
  "receivable",
  "receivables",
  "overdue",
  "transaction",
  "transactions",
  "ledger",
  "entry",
  "entries",
  "payment",
  "payments",
  "paid",
  "received",
  "salary",
  "payroll",
  "rent",
  "tax",
  "gst",
  "vat",
  "budget",
  "pricing",
  "price",
  "product",
  "products",
  "sku",
  "customer",
  "customers",
  "client",
  "vendor",
  "supplier",
  "advice",
  "advise",
  "recommend",
  "recommendation",
  "recommendations",
  "suggest",
  "suggestion",
  "strategy",
  "strategic",
  "improve",
  "grow",
  "growth",
  "reduce",
  "cut",
  "save",
  "afford",
  "buy",
  "purchase",
  "equipment",
  "hire",
  "invest",
  "loan",
  "debt",
  "health",
  "score",
  "break-even",
  "breakeven",
  "burn",
  "bank",
  "transfer",
  "refund",
  "overview",
  "summary",
  "report",
  "financial",
  "finance",
  "money",
  "fund",
  "business",
  "company",
  "cfo",
  "make",
  "earning",
  "earnings",
  "quarter",
  "month",
  "week",
  "year",
  "priority",
  "action",
];

const OFF_TOPIC_PATTERNS = [
  /\bwho is\b/i,
  /\bwho was\b/i,
  /\bwho are\b/i,
  /\bprime minister\b/i,
  /\bpresident\b/i,
  /\bweather\b/i,
  /\brecipe\b/i,
  /\bjoke\b/i,
  /\bpoem\b/i,
  /\bstory\b/i,
  /\bsong\b/i,
  /\bmovie\b/i,
  /\bcricket\b/i,
  /\bfootball\b/i,
  /\bcapital of\b/i,
  /\bhow old is\b/i,
  /\bwrite code\b/i,
  /\bpython\b/i,
  /\bjavascript\b/i,
];

const GREETING_PATTERNS = /^(hi|hello|hey|good morning|good afternoon|good evening|namaste|help|what can you do|greet)[!.,?\s]*$/i;

export function isFinancialDomainQuestion(question: string): boolean {
  const trimmed = normalizeFinancialTranscript(question, "cfo").trim();
  if (!trimmed) return false;
  if (GREETING_PATTERNS.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  const hasFinancialKeyword = FINANCIAL_DOMAIN_KEYWORDS.some((kw) =>
    new RegExp(`\\b${kw.replace("-", "\\-")}\\b`, "i").test(lower)
  );

  if (OFF_TOPIC_PATTERNS.some((rx) => rx.test(lower)) && !hasFinancialKeyword) {
    return false;
  }

  return hasFinancialKeyword;
}

export function detectCFOIntent(question: string): AssistantIntent {
  const normalized = normalizeFinancialTranscript(question, "cfo");
  const q = normalized.toLowerCase().trim();
  if (!isFinancialDomainQuestion(normalized)) {
    return "off_topic";
  }
  if (
    q.includes("afford") ||
    q.includes("buy") ||
    q.includes("equipment") ||
    q.includes("hire")
  ) {
    return "affordability_check";
  }
  if (
    q.includes("cash balance") ||
    q.includes("next month") ||
    q.includes("forecast") ||
    q.includes("runway") ||
    q.includes("shortage")
  ) {
    return "cash_forecast";
  }
  if (
    q.includes("advice") ||
    q.includes("advise") ||
    q.includes("recommend") ||
    q.includes("suggest") ||
    q.includes("strategy") ||
    q.includes("what should i do") ||
    q.includes("improve") ||
    q.includes("priority") ||
    q.includes("action plan")
  ) {
    return "cfo_advice";
  }
  if (
    q.includes("transaction") ||
    q.includes("ledger") ||
    q.includes("recent") ||
    q.includes("latest") ||
    q.includes("entries") ||
    q.includes("refund") ||
    q.includes("transfer")
  ) {
    return "recent_transactions";
  }
  if (
    q.includes("expense") ||
    q.includes("spending") ||
    q.includes("cost") ||
    q.includes("reduce")
  ) {
    return "expense_drivers";
  }
  if (
    q.includes("product") ||
    q.includes("margin") ||
    q.includes("pricing") ||
    q.includes("price")
  ) {
    return "pricing_margin";
  }
  if (q.includes("risk") || q.includes("alert") || q.includes("danger")) {
    return "risk_summary";
  }
  if (
    q.includes("invoice") ||
    q.includes("receivable") ||
    q.includes("overdue") ||
    q.includes("customer")
  ) {
    return "receivables";
  }
  if (q.includes("profit") || q.includes("revenue") || q.includes("income") || q.includes("make")) {
    return "profit_overview";
  }
  return "general_position";
}

function buildGroundedContext(
  intent: AssistantIntent,
  snap: BusinessFinancialSnapshot,
  question: string
): {
  facts: AssistantFact[];
  sources: string[];
  deterministicNarrative: string;
} {
  const c = snap.business.currency;
  const k = snap.kpis;
  const topExpense = snap.expenseAnalysis.categoryComparisons[0];
  const spikedExpense = snap.expenseAnalysis.categoryComparisons.find(
    (x) => x.isUnusualSpike
  );
  const sortedProducts = [...snap.pricing]
    .filter((p) => p.hasValidCostData)
    .sort((a, b) => b.grossMarginPct - a.grossMarginPct);
  const highestMarginProduct = sortedProducts[0];
  const lowestMarginProduct = sortedProducts[sortedProducts.length - 1];

  const baseFacts: AssistantFact[] = [
    { label: "Total Revenue (Period)", value: formatMoney(k.current.totalRevenueMinor, c) },
    { label: "Total Expenses (Period)", value: formatMoney(k.current.totalExpensesMinor, c) },
    { label: "Net Profit", value: `${formatMoney(k.current.netProfitMinor, c)} (${k.current.profitMarginPct}%)` },
    { label: "Available Cash Balance", value: formatMoney(k.availableCashMinor, c) },
    { label: "30-Day Projected Cash", value: formatMoney(snap.forecast30.projectedClosingMinor, c) },
    {
      label: "Outstanding Receivables",
      value: `${formatMoney(k.outstandingReceivablesMinor, c)} (${k.overdueCount} overdue)`,
    },
  ];

  // Extract numeric amount if user asked "can I afford X?"
  const amountMatch = question.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  const requestedMajor = amountMatch ? Number(amountMatch[1]) : null;

  switch (intent) {
    case "profit_overview": {
      const revDelta =
        k.changes.revenuePct !== null
          ? `${k.changes.revenuePct >= 0 ? "+" : ""}${k.changes.revenuePct}% vs prior period`
          : "no prior baseline";
      return {
        facts: baseFacts.slice(0, 4),
        sources: ["Verified Transactions Ledger", "FinancialCalculationService"],
        deterministicNarrative: `**Calculated Financial Result (${snap.window.label})**\n\nFor **${snap.business.name}**, net revenue is **${formatMoney(k.current.totalRevenueMinor, c)}** (${revDelta}), total expenses are **${formatMoney(k.current.totalExpensesMinor, c)}**, and **net profit is ${formatMoney(k.current.netProfitMinor, c)}** (a **${k.current.profitMarginPct}%** net profit margin).\n\n- **Gross Profit:** ${formatMoney(k.current.grossProfitMinor, c)} (${k.current.grossMarginPct}% margin after COGS)\n- **Available Cash:** ${formatMoney(k.availableCashMinor, c)}`,
      };
    }

    case "expense_drivers": {
      const mom = snap.expenseAnalysis.monthOverMonthPct;
      const lines = snap.expenseAnalysis.categoryComparisons
        .slice(0, 4)
        .map(
          (cat) =>
            `- **${cat.category}:** ${formatMoney(cat.currentMonthMinor, c)} (${cat.sharePct}% of spend${
              cat.changePct !== null ? `, ${cat.changePct >= 0 ? "+" : ""}${cat.changePct}% MoM` : ""
            })`
        )
        .join("\n");

      return {
        facts: [
          {
            label: "Current Month Expenses",
            value: formatMoney(snap.expenseAnalysis.currentMonthTotalMinor, c),
          },
          {
            label: "Previous Month Expenses",
            value: formatMoney(snap.expenseAnalysis.previousMonthTotalMinor, c),
          },
          ...(topExpense
            ? [
                {
                  label: "Largest Expense Category",
                  value: `${topExpense.category} (${formatMoney(topExpense.currentMonthMinor, c)})`,
                },
              ]
            : []),
          ...(spikedExpense
            ? [
                {
                  label: "Fastest Growing Category",
                  value: `${spikedExpense.category} (+${spikedExpense.changePct}% MoM)`,
                },
              ]
            : []),
        ],
        sources: ["ExpenseAnalysisService", "Verified Expense Ledger"],
        deterministicNarrative: `**Expense Breakdown & Cost Drivers**\n\nCurrent month expenses total **${formatMoney(snap.expenseAnalysis.currentMonthTotalMinor, c)}**${
          mom !== null
            ? ` (**${mom >= 0 ? "+" : ""}${mom}%** vs ${formatMoney(snap.expenseAnalysis.previousMonthTotalMinor, c)} last month)`
            : ""
        }.\n\n${lines || "No expense records found for this month."}\n\n${
          spikedExpense
            ? `**Actionable Insight:** ${spikedExpense.category} spiked by **+${spikedExpense.changePct}%** MoM. Auditing vendor contracts or pausing lower-ROI spend in ${spikedExpense.category} is your fastest lever to reduce burn.`
            : "Focus cost reductions on your top two discretionary categories while protecting revenue-generating delivery."
        }`,
      };
    }

    case "pricing_margin": {
      const productLines = sortedProducts
        .map(
          (p) =>
            `- **${p.name} (${p.sku}):** ${p.grossMarginPct}% gross margin | Price ${formatMoney(p.sellingPriceMinor, c)} vs Cost ${formatMoney(p.totalVariableCostPerUnitMinor, c)}`
        )
        .join("\n");

      return {
        facts: sortedProducts.slice(0, 3).map((p) => ({
          label: p.name,
          value: `${p.grossMarginPct}% margin (${formatMoney(p.grossProfitPerUnitMinor, c)}/unit)`,
        })),
        sources: ["Product Catalog", "PricingRecommendationService"],
        deterministicNarrative: highestMarginProduct
          ? `**Product Margin Analysis**\n\nYour highest-margin offering is **${highestMarginProduct.name}** at **${highestMarginProduct.grossMarginPct}%** gross margin (${formatMoney(highestMarginProduct.grossProfitPerUnitMinor, c)} profit per unit).\n\n${
              lowestMarginProduct && lowestMarginProduct.sku !== highestMarginProduct.sku
                ? `Your lowest-margin item is **${lowestMarginProduct.name}** at **${lowestMarginProduct.grossMarginPct}%** margin${
                    lowestMarginProduct.recommendedPriceMinor
                      ? ` — Pricing Advisor suggests testing **${formatMoney(lowestMarginProduct.recommendedPriceMinor, c)}** (${lowestMarginProduct.recommendedMarginPct}% margin).`
                      : "."
                  }`
                : ""
            }\n\n**All Active Products:**\n${productLines}`
          : "No products with complete cost data were found. Add selling price and unit cost in the Pricing Advisor to analyze margins.",
      };
    }

    case "affordability_check": {
      const threshold = snap.settings.lowCashThresholdMinor;
      const headroomMinor = Math.max(0, k.availableCashMinor - threshold);
      const requestedMinor =
        requestedMajor && requestedMajor > 0
          ? Math.round(requestedMajor * 100)
          : null;
      const postPurchaseCash =
        requestedMinor !== null ? k.availableCashMinor - requestedMinor : null;
      const projected30After =
        requestedMinor !== null
          ? snap.forecast30.projectedClosingMinor - requestedMinor
          : null;

      let verdict = `With **${formatMoney(k.availableCashMinor, c)}** cash on hand and a **${formatMoney(threshold, c)}** safety buffer, your discretionary cash headroom today is **${formatMoney(headroomMinor, c)}**.`;
      if (requestedMinor !== null && postPurchaseCash !== null && projected30After !== null) {
        const safe = postPurchaseCash >= threshold && projected30After >= threshold;
        verdict = safe
          ? `**Yes — affordable within safety guardrails.** Spending **${formatMoney(requestedMinor, c)}** leaves **${formatMoney(postPurchaseCash, c)}** cash today and **${formatMoney(projected30After, c)}** projected in 30 days (above your ${formatMoney(threshold, c)} threshold).`
          : `**Caution — strains cash buffer.** Spending **${formatMoney(requestedMinor, c)}** reduces cash to **${formatMoney(postPurchaseCash, c)}** today and **${formatMoney(projected30After, c)}** projected in 30 days, breaching your ${formatMoney(threshold, c)} safety floor. Consider collecting ${formatMoney(k.overdueReceivablesMinor, c)} in overdue invoices first or financing the purchase.`;
      }

      return {
        facts: [
          { label: "Available Cash Today", value: formatMoney(k.availableCashMinor, c) },
          { label: "Configured Safety Floor", value: formatMoney(threshold, c) },
          { label: "Spendable Headroom", value: formatMoney(headroomMinor, c) },
          { label: "30-Day Projected Cash", value: formatMoney(snap.forecast30.projectedClosingMinor, c) },
        ],
        sources: ["Cash Balance Ledger", "CashFlowForecastService", "Business Settings"],
        deterministicNarrative: `**Affordability & Liquidity Assessment**\n\n${verdict}\n\n- **30-Day Forecast Closing Cash (before purchase):** ${formatMoney(snap.forecast30.projectedClosingMinor, c)}\n- **Overdue Receivables Available to Collect:** ${formatMoney(k.overdueReceivablesMinor, c)}`,
      };
    }

    case "cash_forecast": {
      return {
        facts: [
          { label: "Current Cash Balance", value: formatMoney(snap.forecast30.openingCashMinor, c) },
          { label: "30-Day Expected Inflows", value: formatMoney(snap.forecast30.totalExpectedInflowMinor, c) },
          { label: "30-Day Expected Outflows", value: formatMoney(snap.forecast30.totalExpectedOutflowMinor, c) },
          { label: "30-Day Projected Cash", value: formatMoney(snap.forecast30.projectedClosingMinor, c) },
        ],
        sources: ["CashFlowForecastService", "Recurring Schedules", "Open Invoices"],
        deterministicNarrative: `**30-Day Cash Flow Projection**\n\nStarting from **${formatMoney(snap.forecast30.openingCashMinor, c)}**, our deterministic forecast projects **${formatMoney(snap.forecast30.totalExpectedInflowMinor, c)}** in inflows and **${formatMoney(snap.forecast30.totalExpectedOutflowMinor, c)}** in outflows, resulting in an estimated closing balance of **${formatMoney(snap.forecast30.projectedClosingMinor, c)}**.\n\n${
          snap.forecast30.shortfallDetected
            ? `**Warning:** Potential cash shortfall detected on ${snap.forecast30.shortfallDate}.`
            : snap.forecast30.belowThresholdMessage ??
              "No cash shortfall is projected within the next 30 days."
        }\n\n*Confidence note:* ${snap.forecast30.confidenceNote}`,
      };
    }

    case "risk_summary": {
      const riskLines = snap.risks
        .map(
          (r) =>
            `- **[${r.level.toUpperCase()}] ${r.title}:** ${r.description} *Action:* ${r.recommendedAction}`
        )
        .join("\n");

      return {
        facts: [
          { label: "Active Risk Alerts", value: String(snap.risks.length) },
          {
            label: "High Severity Risks",
            value: String(snap.risks.filter((r) => r.level === "high").length),
          },
          {
            label: "Financial Health Score",
            value: snap.health.hasEnoughData
              ? `${snap.health.overallScore}/100 (${snap.health.statusLabel})`
              : "Not enough data",
          },
        ],
        sources: ["RiskDetectionService", "FinancialHealthService"],
        deterministicNarrative:
          snap.risks.length > 0
            ? `**Active Financial Risks (${snap.risks.length})**\n\n${riskLines}`
            : "**No Active Risk Alerts**\n\nAll monitored thresholds (cash balance, expense growth, revenue trend, overdue invoices, and 30-day forecast) are currently within healthy limits.",
      };
    }

    case "receivables": {
      return {
        facts: [
          { label: "Total Receivables", value: formatMoney(k.outstandingReceivablesMinor, c) },
          { label: "Overdue Receivables", value: formatMoney(k.overdueReceivablesMinor, c) },
          { label: "Overdue Invoice Count", value: String(k.overdueCount) },
        ],
        sources: ["Invoices & Payments Ledger"],
        deterministicNarrative: `**Accounts Receivable Status**\n\nTotal open receivables are **${formatMoney(k.outstandingReceivablesMinor, c)}**, of which **${formatMoney(k.overdueReceivablesMinor, c)}** (${k.overdueCount} invoice${k.overdueCount === 1 ? "" : "s"}) is overdue. Collecting overdue balances will increase your available cash from **${formatMoney(k.availableCashMinor, c)}** to **${formatMoney(k.availableCashMinor + k.overdueReceivablesMinor, c)}**.`,
      };
    }

    case "recent_transactions": {
      const recent = snap.recentTransactions.slice(0, 5);
      const txLines = recent
        .map(
          (tx) =>
            `- **${tx.type.toUpperCase()} · ${formatMoney(tx.amountMinor, c)}** — ${tx.description} (*${tx.category}*, ${new Date(tx.date).toLocaleDateString()})`
        )
        .join("\n");

      return {
        facts: [
          { label: "Recent Ledger Entries", value: String(snap.recentTransactions.length) },
          { label: "Total Revenue (Period)", value: formatMoney(k.current.totalRevenueMinor, c) },
          { label: "Total Expenses (Period)", value: formatMoney(k.current.totalExpensesMinor, c) },
          { label: "Available Cash Balance", value: formatMoney(k.availableCashMinor, c) },
        ],
        sources: ["Verified Transactions Ledger"],
        deterministicNarrative:
          recent.length > 0
            ? `**Latest Transactions for ${snap.business.name}**\n\n${txLines}\n\nYour period inflows stand at **${formatMoney(k.current.totalRevenueMinor, c)}** against **${formatMoney(k.current.totalExpensesMinor, c)}** in expenses, leaving **${formatMoney(k.availableCashMinor, c)}** available cash.`
            : `**No Transactions Recorded Yet**\n\nYour ledger for **${snap.business.name}** currently has no posted transactions. Your opening available cash balance is **${formatMoney(k.availableCashMinor, c)}**. Use Voice Entry or Manual Entry on the Transactions page to log your first income or expense.`,
      };
    }

    case "cfo_advice": {
      const topRecs = snap.recommendations.slice(0, 3);
      const recLines =
        topRecs.length > 0
          ? topRecs
              .map(
                (rec, idx) =>
                  `${idx + 1}. **${rec.title} (${rec.priority.toUpperCase()}):** ${rec.description} *Expected impact:* ${rec.impact}`
              )
              .join("\n")
          : `1. **Establish Live Ledger Baseline:** Record at least one full week of income and operating expenses so variance and pricing trends become measurable.\n2. **Protect Cash Buffer:** Keep available cash (**${formatMoney(k.availableCashMinor, c)}**) above your **${formatMoney(snap.settings.lowCashThresholdMinor, c)}** safety floor.`;

      return {
        facts: [
          { label: "Available Cash", value: formatMoney(k.availableCashMinor, c) },
          { label: "Net Profit Margin", value: `${k.current.profitMarginPct}%` },
          { label: "Active Risk Alerts", value: String(snap.risks.length) },
          {
            label: "Financial Health",
            value: snap.health.hasEnoughData
              ? `${snap.health.overallScore}/100 (${snap.health.statusLabel})`
              : "Building baseline",
          },
        ],
        sources: [
          "AIRecommendationService",
          "RiskDetectionService",
          "FinancialHealthService",
        ],
        deterministicNarrative: `**Strategic CFO Recommendations for ${snap.business.name}**\n\n${recLines}\n\n- **Immediate Cash Focus:** Available cash is **${formatMoney(k.availableCashMinor, c)}** with **${formatMoney(k.overdueReceivablesMinor, c)}** in overdue receivables.`,
      };
    }

    case "off_topic": {
      return {
        facts: [
          { label: "Available Cash", value: formatMoney(k.availableCashMinor, c) },
          { label: "Revenue (Period)", value: formatMoney(k.current.totalRevenueMinor, c) },
          { label: "Net Profit", value: formatMoney(k.current.netProfitMinor, c) },
        ],
        sources: ["Personal AI CFO Policy Guard"],
        deterministicNarrative: `I am your **Personal AI CFO** for **${snap.business.name}** — I focus exclusively on your company's financial performance, transactions, cash flow, pricing, risks, and CFO strategy.\n\nPlease ask me about:\n- **Income, expenses & profit margins**\n- **Recent ledger transactions & cash flow forecasts**\n- **Financial risks, overdue invoices & break-even pricing**\n- **Affordability checks & strategic CFO advice**`,
      };
    }

    case "general_position":
    default: {
      return {
        facts: baseFacts,
        sources: [
          "FinancialCalculationService",
          "FinancialHealthService",
          "CashFlowForecastService",
        ],
        deterministicNarrative: `**Executive Financial Position — ${snap.business.name}**\n\n- **Revenue (${snap.window.label}):** ${formatMoney(k.current.totalRevenueMinor, c)}\n- **Expenses (${snap.window.label}):** ${formatMoney(k.current.totalExpensesMinor, c)}\n- **Net Profit:** ${formatMoney(k.current.netProfitMinor, c)} (${k.current.profitMarginPct}% margin)\n- **Available Cash:** ${formatMoney(k.availableCashMinor, c)}\n- **30-Day Projected Cash:** ${formatMoney(snap.forecast30.projectedClosingMinor, c)}\n- **Financial Health Score:** ${snap.health.hasEnoughData ? `${snap.health.overallScore}/100 (${snap.health.statusLabel})` : "Not enough data"}\n- **Active Risk Alerts:** ${snap.risks.length}`,
      };
    }
  }
}

export async function answerCFOQuestion(params: {
  question: string;
  snapshot: BusinessFinancialSnapshot;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<AssistantReplyResult> {
  const question = normalizeFinancialTranscript(params.question, "cfo");
  const { snapshot, history } = params;
  const intent = detectCFOIntent(question);
  const grounded = buildGroundedContext(intent, snapshot, question);

  if (intent === "off_topic") {
    return {
      content: grounded.deterministicNarrative,
      structuredFacts: grounded.facts,
      sourceReferences: grounded.sources,
      mode: "deterministic",
      intent,
    };
  }

  const apiKey = (
    process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY
  )?.trim();
  const providerPref = snapshot.settings.aiProvider ?? "auto";

  if (!apiKey || providerPref === "deterministic") {
    return {
      content: `${grounded.deterministicNarrative}\n\n---\n*Mode: Deterministic Local CFO Engine (verified database metrics, no external Gemini call required).*`,
      structuredFacts: grounded.facts,
      sourceReferences: grounded.sources,
      mode: "deterministic",
      intent,
    };
  }

  // Google Gemini Generative Language API (v1beta)
  const rawModel =
    snapshot.settings.aiModel ||
    process.env.GEMINI_MODEL ||
    "gemini-3.5-flash-lite";
  const model =
    rawModel.startsWith("gpt-") || rawModel === "gemini-2.5-flash"
      ? "gemini-3.5-flash-lite"
      : rawModel;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  try {
    const recentTxSummary = snapshot.recentTransactions
      .slice(0, 5)
      .map(
        (tx) =>
          `${tx.type} ${formatMoney(tx.amountMinor, snapshot.business.currency)} (${tx.category}: ${tx.description})`
      )
      .join("; ");

    const geminiContents = [
      ...history.slice(-4).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      {
        role: "user",
        parts: [
          {
            text: `Business Profile: ${snapshot.business.name} (${snapshot.business.businessType}, ${snapshot.business.industry}, ${snapshot.business.country}, Currency: ${snapshot.business.currency})\nUser Question: ${question}\n\nVerified Business Facts:\n${JSON.stringify(
              grounded.facts
            )}\n\nLatest Transactions: ${recentTxSummary || "None recorded yet"}\n\nCalculated Summary:\n${grounded.deterministicNarrative}`,
          },
        ],
      },
    ];

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: "You are Personal AI CFO, a seasoned Chief Financial Officer advising this business owner. Answer concisely, decisively, and practically using ONLY the verified business financial data provided. Cover income, expenses, transactions, cash flow, risks, pricing, and actionable CFO advice. NEVER invent numbers or alter calculated totals. If a question is unrelated to business finance or company data, politely decline and steer back to business finances. Return valid JSON matching {\"answer\": string, \"keyObservations\": string[]}.",
            },
          ],
        },
        contents: geminiContents,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              answer: { type: "STRING" },
              keyObservations: {
                type: "ARRAY",
                items: { type: "STRING" },
              },
            },
            required: ["answer"],
          },
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new Error(`Google Gemini API returned ${response.status}`);
    }

    const payload = await response.json();
    const rawContent = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = llmJsonSchema.parse(JSON.parse(rawContent));

    const obs =
      parsed.keyObservations && parsed.keyObservations.length > 0
        ? `\n\n**Key Takeaways:**\n${parsed.keyObservations.map((o) => `- ${o}`).join("\n")}`
        : "";

    return {
      content: `${parsed.answer}${obs}`,
      structuredFacts: grounded.facts,
      sourceReferences: grounded.sources,
      mode: "llm",
      intent,
    };
  } catch {
    // Graceful deterministic fallback if Gemini request fails or returns invalid output
    return {
      content: `${grounded.deterministicNarrative}\n\n---\n*Mode: Deterministic Fallback (Google Gemini unavailable or invalid response; built from verified ledger calculations).*`,
      structuredFacts: grounded.facts,
      sourceReferences: grounded.sources,
      mode: "deterministic",
      intent,
    };
  }
}
