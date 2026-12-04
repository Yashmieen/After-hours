/**
 * Context-aware speech-to-text and phonetic typo correction for
 * Personal AI CFO financial transactions and CFO voice queries.
 *
 * Examples:
 * - "Paid 12,500 for awas hosting via upa" -> "Paid 12,500 for AWS hosting via UPI"
 * - "Received 2 lack via cache" -> "Received 2 lakh via cash"
 * - "What is my net prophet and cache balance?" -> "What is my net profit and cash balance?"
 */
export function normalizeFinancialTranscript(
  raw: string,
  context: "transaction" | "cfo" = "cfo"
): string {
  let text = raw.trim();
  if (!text) return "";

  const rules: Array<[RegExp, string | ((...args: string[]) => string)]> = [
    // UPI & Indian digital payment rails
    [/\b(?:u\s*\.?\s*p\s*\.?\s*i|u\s*\.?\s*p\s*\.?\s*a|upa|upai|upay|you\s+pi|you\s+pay|yuppie|yupi)\b/gi, "UPI"],
    [/\b(via|by|on|using|through|from)\s+up\b/gi, "$1 UPI"],
    [/\b(?:g\s*pay|ji\s*pay|gee\s*pay|gpay)\b/gi, "GPay"],
    [/\b(?:phone\s*pay|fone\s*pay|phone\s*pe|phonepe)\b/gi, "PhonePe"],
    [/\b(?:pay\s*tm|pay\s*time|pay\s*team|paytm)\b/gi, "Paytm"],
    [/\b(?:n\s*e\s*f\s*t|nept|neft)\b/gi, "NEFT"],
    [/\b(?:r\s*t\s*g\s*s|artiges|rtgs)\b/gi, "RTGS"],
    [/\b(?:i\s*m\s*p\s*s|imps)\b/gi, "IMPS"],

    // Tech & financial acronyms
    [/\b(?:a\s*w\s*s|awas|aws)\b/gi, "AWS"],
    [/\b(?:s\s*a\s*a\s*s|saaz|sass|saas)\b/gi, "SaaS"],
    [/\b(?:c\s*f\s*o|seefo|sea\s+foe|see\s+foe|cfo)\b/gi, "CFO"],
    [/\b(?:g\s*s\s*t|j\s*s\s*t|jst|gst)\b/gi, "GST"],
    [/\b(?:t\s*d\s*s|tds)\b/gi, "TDS"],
    [/\b(?:e\s*m\s*i|emi)\b/gi, "EMI"],
    [/\b(?:r\s*o\s*i|roi)\b/gi, "ROI"],

    // Currency & Indian scale words misheard by STT
    [/\b(\d+(?:\.\d+)?)\s*(?:lacks|lacs|lack|lac|lakhs|lak)\b/gi, "$1 lakh"],
    [/\b(\d+(?:\.\d+)?)\s*(?:crows|corores|crores|crors|crow|corore|cror|crore)\b/gi, "$1 crore"],
    [/\b(?:rupiya|rupaya|roopees|rupes|rupee's)\b/gi, "rupees"],

    // Context-specific homophones ("cache" -> "cash", "prophet" -> "profit", "celery" -> "salary", "rant" -> "rent")
    [
      /\b(via|by|in|with|petty|available|initial|opening|closing)\s+cache\b/gi,
      "$1 cash",
    ],
    [
      /\bcache\s+(flow|balance|shortfall|shortage|runway|on\s+hand|reserve|reserves|buffer)\b/gi,
      "cash $1",
    ],
    [
      /\b(net|gross|operating|total|monthly|this\s+month(?:'s)?|high|low|my|our)\s+prophets?\b/gi,
      "$1 profit",
    ],
    [
      /\b(paid|pay|for|staff|monthly|employee|employees)\s+celery\b/gi,
      "$1 salary",
    ],
    [
      /\b(paid|pay|for|office|monthly|shop|store)\s+rant\b/gi,
      "$1 rent",
    ],
    [/\bin\s+voices\b/gi, "invoices"],
    [/\bin\s+voice\b/gi, "invoice"],
    [/\bsoft\s+w(?:are|ear)\b/gi, "software"],

    // Common spelling slips
    [/\b(?:expences|expanses|expanse)\b/gi, "expenses"],
    [/\b(?:revenu|revanue)\b/gi, "revenue"],
    [/\b(?:tranfer|transper)\b/gi, "transfer"],
    [/\bpayed\b/gi, "paid"],
    [/\b(?:recieved|receved|recevied)\b/gi, "received"],
    [/\b(?:salery|sallery)\b/gi, "salary"],
    [/\bbuisness\b/gi, "business"],
    [/\b(?:transation|transection)\b/gi, "transaction"],
  ];

  for (const [pattern, replacement] of rules) {
    if (typeof replacement === "string") {
      text = text.replace(pattern, replacement);
    } else {
      text = text.replace(pattern, replacement);
    }
  }

  // In pure transaction dictation mode, standalone "cache" always means cash
  if (context === "transaction") {
    text = text.replace(/\bcache\b/gi, "cash");
  }

  return text.replace(/\s{2,}/g, " ").trim();
}
