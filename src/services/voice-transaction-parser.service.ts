import { z } from "zod";
import { subDays, format as formatDate } from "date-fns";
import { normalizeFinancialTranscript } from "@/lib/utils/voice-autocorrect";

export type ParsedTxType =
  | "income"
  | "expense"
  | "transfer"
  | "refund"
  | "adjustment";

export type ParsedPaymentMethod =
  | "bank_transfer"
  | "upi"
  | "card"
  | "cash"
  | "cheque"
  | "other";

export type ParsedFrequency = "daily" | "weekly" | "monthly" | "quarterly" | "yearly";

export interface ParsedVoiceTransaction {
  type: ParsedTxType;
  amount: string; // major unit decimal string e.g. "12500.00", or "" if undetected
  category: string;
  description: string;
  date: string; // YYYY-MM-DD
  paymentMethod: ParsedPaymentMethod;
  recurring: {
    enabled: boolean;
    frequency: ParsedFrequency;
  };
  notes: string;
  confidence: "high" | "medium" | "low";
  warnings: string[];
}

export interface VoiceParseResult {
  parsed: ParsedVoiceTransaction;
  parserMode: "gemini" | "deterministic";
  rawTranscript: string;
}

const geminiParsedSchema = z.object({
  type: z.enum(["income", "expense", "transfer", "refund", "adjustment"]),
  amountMajor: z.number().nonnegative().nullable().optional(),
  category: z.string().min(1).max(80),
  description: z.string().min(1).max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  paymentMethod: z
    .enum(["bank_transfer", "upi", "card", "cash", "cheque", "other"])
    .optional(),
  recurringEnabled: z.boolean().optional(),
  recurringFrequency: z
    .enum(["daily", "weekly", "monthly", "quarterly", "yearly"])
    .optional(),
  notes: z.string().max(300).optional(),
});

const DEFAULT_EXPENSE_CATEGORIES = [
  "Rent",
  "Salaries",
  "Marketing",
  "Utilities",
  "Inventory",
  "Transport",
  "Software",
  "Office supplies",
  "Equipment",
  "Taxes",
  "Miscellaneous",
];

const DEFAULT_INCOME_CATEGORIES = [
  "Product Sales",
  "Consulting Services",
  "SaaS Subscriptions",
  "Retainers",
  "Support & Maintenance",
];

function extractMajorAmount(text: string): string {
  const cleaned = text.replace(/,/g, "").replace(/[₹$€£]/g, " ");

  // Match phrases like "1.5 lakh", "2 lakhs", "1.2L", "45k", "1.5m", or plain numbers
  const lakhMatch = cleaned.match(/\b(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|l)\b/i);
  if (lakhMatch) {
    const val = Number(lakhMatch[1]) * 100000;
    if (Number.isFinite(val) && val > 0) return val.toFixed(2);
  }

  const croreMatch = cleaned.match(/\b(\d+(?:\.\d+)?)\s*(?:crores?|cr)\b/i);
  if (croreMatch) {
    const val = Number(croreMatch[1]) * 10000000;
    if (Number.isFinite(val) && val > 0) return val.toFixed(2);
  }

  const kMatch = cleaned.match(/\b(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    const val = Number(kMatch[1]) * 1000;
    if (Number.isFinite(val) && val > 0) return val.toFixed(2);
  }

  // Prefer numbers not clearly part of a 4-digit year (e.g. 2025/2026 in dates)
  const numericMatches = Array.from(cleaned.matchAll(/\b(\d+(?:\.\d{1,2})?)\b/g))
    .map((m) => m[1])
    .filter((token) => !/^20\d{2}$/.test(token));

  if (numericMatches.length > 0) {
    const val = Number(numericMatches[0]);
    if (Number.isFinite(val) && val > 0) {
      return val.toFixed(2);
    }
  }

  return "";
}

function inferType(
  lower: string,
  modeHint?: "all" | "income" | "expense"
): ParsedTxType {
  if (/\b(refund|refunded|chargeback|returned)\b/.test(lower)) {
    return "refund";
  }
  if (/\b(bank transfer|transferred|internal transfer|moved funds)\b/.test(lower)) {
    return "transfer";
  }

  const incomeScore = [
    /\b(received|earned|sold|sale|sales|income|revenue|collected|deposit|retainer|client paid|customer paid|invoice paid|fee received)\b/.test(
      lower
    ),
  ].filter(Boolean).length;

  const expenseScore = [
    /\b(spent|paid|bought|purchased|expense|bill|rent|salary|salaries|payroll|marketing|ads|software|hosting|aws|utilities|electricity|fuel|transport|inventory|equipment|office supplies|tax|gst|subscription)\b/.test(
      lower
    ),
  ].filter(Boolean).length;

  if (incomeScore > expenseScore) return "income";
  if (expenseScore > incomeScore) return "expense";
  if (modeHint === "income") return "income";
  if (modeHint === "expense") return "expense";
  return "expense";
}

function inferCategory(
  lower: string,
  type: ParsedTxType,
  availableCategories?: string[]
): string {
  const pool =
    availableCategories && availableCategories.length > 0
      ? availableCategories
      : type === "income"
      ? DEFAULT_INCOME_CATEGORIES
      : DEFAULT_EXPENSE_CATEGORIES;

  // Check explicit category name mentions first
  for (const cat of pool) {
    if (lower.includes(cat.toLowerCase())) {
      return cat;
    }
  }

  if (type === "income") {
    if (/\b(consult|advisory|service|services|project)\b/.test(lower)) {
      return "Consulting Services";
    }
    if (/\b(saas|subscription|monthly plan|plan)\b/.test(lower)) {
      return "SaaS Subscriptions";
    }
    if (/\b(retainer)\b/.test(lower)) {
      return "Retainers";
    }
    if (/\b(support|maintenance|amc)\b/.test(lower)) {
      return "Support & Maintenance";
    }
    return "Product Sales";
  }

  if (/\b(rent|lease|office space|coworking)\b/.test(lower)) return "Rent";
  if (/\b(salary|salaries|payroll|wages|staff|stipend)\b/.test(lower))
    return "Salaries";
  if (/\b(marketing|ads|facebook|meta|google ads|campaign|seo|promo)\b/.test(lower))
    return "Marketing";
  if (/\b(utility|utilities|electric|electricity|power|water|internet|wifi|broadband|phone)\b/.test(lower))
    return "Utilities";
  if (/\b(inventory|stock|raw material|goods|packaging|wholesale)\b/.test(lower))
    return "Inventory";
  if (/\b(transport|travel|uber|ola|cab|taxi|fuel|petrol|diesel|flight|train|courier|shipping|delivery)\b/.test(lower))
    return "Transport";
  if (/\b(software|aws|cloud|saas|hosting|domain|figma|slack|notion|subscription|license|api)\b/.test(lower))
    return "Software";
  if (/\b(office supply|office supplies|stationery|paper|ink|toner|pantry)\b/.test(lower))
    return "Office supplies";
  if (/\b(equipment|laptop|macbook|computer|monitor|desk|chair|machine|hardware|printer)\b/.test(lower))
    return "Equipment";
  if (/\b(tax|taxes|gst|tds|vat|income tax)\b/.test(lower)) return "Taxes";

  return "Miscellaneous";
}

function inferPaymentMethod(lower: string): ParsedPaymentMethod {
  if (/\b(upi|gpay|google pay|phonepe|paytm|bhim)\b/.test(lower)) return "upi";
  if (/\b(card|credit card|debit card|visa|mastercard|amex)\b/.test(lower))
    return "card";
  if (/\b(cash|petty cash)\b/.test(lower)) return "cash";
  if (/\b(cheque|check)\b/.test(lower)) return "cheque";
  if (/\b(bank|neft|rtgs|imps|wire|ach|transfer)\b/.test(lower))
    return "bank_transfer";
  return "bank_transfer";
}

function inferDate(lower: string, referenceDate: Date): string {
  const isoMatch = lower.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  if (/\bday before yesterday\b/.test(lower)) {
    return formatDate(subDays(referenceDate, 2), "yyyy-MM-dd");
  }
  if (/\byesterday\b/.test(lower)) {
    return formatDate(subDays(referenceDate, 1), "yyyy-MM-dd");
  }
  return formatDate(referenceDate, "yyyy-MM-dd");
}

function inferRecurring(lower: string): {
  enabled: boolean;
  frequency: ParsedFrequency;
} {
  if (/\b(every day|daily)\b/.test(lower)) {
    return { enabled: true, frequency: "daily" };
  }
  if (/\b(every week|weekly)\b/.test(lower)) {
    return { enabled: true, frequency: "weekly" };
  }
  if (/\b(every quarter|quarterly)\b/.test(lower)) {
    return { enabled: true, frequency: "quarterly" };
  }
  if (/\b(every year|yearly|annually)\b/.test(lower)) {
    return { enabled: true, frequency: "yearly" };
  }
  if (/\b(every month|monthly|recurring)\b/.test(lower)) {
    return { enabled: true, frequency: "monthly" };
  }
  return { enabled: false, frequency: "monthly" };
}

function buildCleanDescription(transcript: string, category: string, type: ParsedTxType): string {
  const trimmed = transcript.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return `${type === "income" ? "Income" : "Expense"} — ${category}`;
  }
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return capitalized.length > 140 ? `${capitalized.slice(0, 137)}...` : capitalized;
}

export function parseTransactionDeterministically(params: {
  transcript: string;
  modeHint?: "all" | "income" | "expense";
  availableCategories?: string[];
  referenceDate?: Date;
}): ParsedVoiceTransaction {
  const { modeHint, availableCategories } = params;
  const transcript = normalizeFinancialTranscript(params.transcript, "transaction");
  const referenceDate = params.referenceDate ?? new Date();
  const lower = transcript.toLowerCase();

  const type = inferType(lower, modeHint);
  const amount = extractMajorAmount(transcript);
  const category = inferCategory(lower, type, availableCategories);
  const paymentMethod = inferPaymentMethod(lower);
  const date = inferDate(lower, referenceDate);
  const recurring = inferRecurring(lower);
  const description = buildCleanDescription(transcript, category, type);

  const warnings: string[] = [];
  if (!amount) {
    warnings.push(
      "Could not detect an amount clearly. Please enter or verify the amount before saving."
    );
  }

  return {
    type,
    amount,
    category,
    description,
    date,
    paymentMethod,
    recurring,
    notes: `Captured via Voice/Smart Entry: "${transcript.trim().slice(0, 220)}"`,
    confidence: amount ? "high" : "low",
    warnings,
  };
}

export async function parseVoiceTransaction(params: {
  transcript: string;
  currency: string;
  modeHint?: "all" | "income" | "expense";
  availableCategories?: string[];
  aiProvider?: "auto" | "gemini" | "deterministic";
  aiModel?: string;
}): Promise<VoiceParseResult> {
  const normalizedTranscript = normalizeFinancialTranscript(
    params.transcript,
    "transaction"
  );
  const baseline = parseTransactionDeterministically({
    transcript: normalizedTranscript,
    modeHint: params.modeHint,
    availableCategories: params.availableCategories,
  });

  const apiKey = (
    process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY
  )?.trim();

  if (!apiKey || params.aiProvider === "deterministic") {
    return {
      parsed: baseline,
      parserMode: "deterministic",
      rawTranscript: normalizedTranscript,
    };
  }

  const rawModel =
    params.aiModel || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const model =
    rawModel.startsWith("gpt-") || rawModel === "gemini-2.5-flash"
      ? "gemini-3.5-flash-lite"
      : rawModel;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  try {
    const todayIso = formatDate(new Date(), "yyyy-MM-dd");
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
              text: `You extract structured bookkeeping transactions from spoken user transcripts for a business ledger (Currency: ${params.currency}, Today: ${todayIso}). Contextually auto-correct speech-to-text phonetic slips (e.g., "upa"/"upai" -> "UPI", "awas" -> "AWS", "cache" -> "cash", "lack" -> "lakh", "celery" -> "salary"). Never invent amounts not present in the transcript. If amount is missing or unclear, set amountMajor to null. Choose the closest standard category (${[
                ...DEFAULT_INCOME_CATEGORIES,
                ...DEFAULT_EXPENSE_CATEGORIES,
                ...(params.availableCategories ?? []),
              ].join(", ")}). Clean up the description so corrected terms like UPI/AWS/cash are spelled properly. Return JSON only.`,
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Spoken transcript: "${normalizedTranscript}"\nPage mode hint: ${
                  params.modeHint ?? "all"
                }`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              type: {
                type: "STRING",
                enum: ["income", "expense", "transfer", "refund", "adjustment"],
              },
              amountMajor: { type: "NUMBER", nullable: true },
              category: { type: "STRING" },
              description: { type: "STRING" },
              date: { type: "STRING" },
              paymentMethod: {
                type: "STRING",
                enum: ["bank_transfer", "upi", "card", "cash", "cheque", "other"],
              },
              recurringEnabled: { type: "BOOLEAN" },
              recurringFrequency: {
                type: "STRING",
                enum: ["daily", "weekly", "monthly", "quarterly", "yearly"],
              },
              notes: { type: "STRING" },
            },
            required: ["type", "category", "description"],
          },
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`Gemini parse status ${response.status}`);
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    const ai = geminiParsedSchema.parse(JSON.parse(rawText));

    const amountStr =
      typeof ai.amountMajor === "number" && ai.amountMajor > 0
        ? ai.amountMajor.toFixed(2)
        : baseline.amount;

    const warnings: string[] = [];
    if (!amountStr) {
      warnings.push(
        "Amount was not spoken clearly. Please fill in the exact amount before confirming."
      );
    }

    return {
      parsed: {
        type: ai.type,
        amount: amountStr,
        category: ai.category,
        description: ai.description,
        date: ai.date ?? baseline.date,
        paymentMethod: ai.paymentMethod ?? baseline.paymentMethod,
        recurring: {
          enabled: ai.recurringEnabled ?? baseline.recurring.enabled,
          frequency: ai.recurringFrequency ?? baseline.recurring.frequency,
        },
        notes: ai.notes ?? baseline.notes,
        confidence: amountStr ? "high" : "low",
        warnings,
      },
      parserMode: "gemini",
      rawTranscript: normalizedTranscript,
    };
  } catch {
    return {
      parsed: baseline,
      parserMode: "deterministic",
      rawTranscript: normalizedTranscript,
    };
  }
}
