"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useVoiceAssistant } from "@/hooks/use-voice-assistant";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney, parseDecimalToMinor } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";
import type { LedgerItem } from "./transaction-ledger";
import type { ParsedVoiceTransaction } from "@/services/voice-transaction-parser.service";

interface VoiceCapturePanelProps {
  mode: "all" | "income" | "expense";
  currency: string;
  availableCategoryOptions: string[];
  onConfirmedSave: (payload: {
    type: LedgerItem["type"];
    amount: string;
    category: string;
    description: string;
    date: string;
    paymentMethod: LedgerItem["paymentMethod"];
    notes: string;
    recurring: {
      enabled: boolean;
      frequency: "weekly" | "monthly" | "quarterly" | "yearly";
    };
  }) => Promise<void>;
  onCancel: () => void;
  saving: boolean;
}

export function VoiceCapturePanel({
  mode,
  currency,
  availableCategoryOptions,
  onConfirmedSave,
  onCancel,
  saving,
}: VoiceCapturePanelProps) {
  const voice = useVoiceAssistant({ context: "transaction" });
  const [rawInput, setRawInput] = React.useState("");
  const [analyzing, setAnalyzing] = React.useState(false);
  const [parseError, setParseError] = React.useState("");
  const [parserMode, setParserMode] = React.useState<
    "gemini" | "deterministic" | null
  >(null);
  const [warnings, setWarnings] = React.useState<string[]>([]);

  // Transparent review draft (never auto-saved without confirmation)
  const [reviewReady, setReviewReady] = React.useState(false);
  const [rType, setRType] = React.useState<LedgerItem["type"]>(
    mode === "expense" ? "expense" : "income"
  );
  const [rAmount, setRAmount] = React.useState("");
  const [rCategory, setRCategory] = React.useState(
    mode === "expense" ? "Software" : "Product Sales"
  );
  const [rDescription, setRDescription] = React.useState("");
  const [rDate, setRDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [rMethod, setRMethod] =
    React.useState<LedgerItem["paymentMethod"]>("bank_transfer");
  const [rNotes, setRNotes] = React.useState("");
  const [rRecurring, setRRecurring] = React.useState(false);
  const [rFrequency, setRFrequency] = React.useState<
    "weekly" | "monthly" | "quarterly" | "yearly"
  >("monthly");

  const analyzeTranscript = React.useCallback(
    async (textToParse: string) => {
      const cleaned = textToParse.trim();
      if (cleaned.length < 2) {
        setParseError("Speak or type a short transaction description first.");
        return;
      }

      setAnalyzing(true);
      setParseError("");
      try {
        const res = await apiFetch<{
          parsed: ParsedVoiceTransaction;
          parserMode: "gemini" | "deterministic";
          rawTranscript: string;
        }>("/api/ai/parse-transaction", {
          method: "POST",
          body: JSON.stringify({
            transcript: cleaned,
            modeHint: mode,
          }),
        });

        const p = res.parsed;
        const resolvedType =
          mode === "income"
            ? "income"
            : mode === "expense"
            ? "expense"
            : p.type;

        setRType(resolvedType);
        setRAmount(p.amount);
        setRCategory(p.category);
        setRDescription(p.description);
        setRDate(p.date);
        setRMethod(p.paymentMethod);
        setRNotes(p.notes);
        setRRecurring(p.recurring.enabled);
        setRFrequency(
          p.recurring.frequency === "daily" ? "weekly" : p.recurring.frequency
        );
        setWarnings(p.warnings ?? []);
        setParserMode(res.parserMode);
        setReviewReady(true);
      } catch (err) {
        setParseError(
          err instanceof Error ? err.message : "Failed to analyze voice entry"
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [mode]
  );

  const handleTapSpeak = () => {
    if (voice.isListening) {
      voice.stopListening();
      return;
    }
    setParseError("");
    voice.startListening((finalText) => {
      setRawInput(finalText);
      void analyzeTranscript(finalText);
    });
  };

  const previewAmountMinor = React.useMemo(() => {
    try {
      if (!rAmount) return null;
      return parseDecimalToMinor(rAmount);
    } catch {
      return null;
    }
  }, [rAmount]);

  const categoryChoices = React.useMemo(() => {
    return Array.from(
      new Set([rCategory, ...availableCategoryOptions].filter(Boolean))
    );
  }, [rCategory, availableCategoryOptions]);

  const displayedTranscript = voice.isListening
    ? [voice.transcript, voice.interimTranscript].filter(Boolean).join(" ")
    : rawInput;

  return (
    <div className="space-y-4">
      {!reviewReady ? (
        <div className="flex flex-col items-center text-center pt-3 pb-1 space-y-5">
          {/* Minimal Glowing Mic Orb */}
          <div className="relative flex items-center justify-center">
            <div
              className={cn(
                "absolute h-32 w-32 rounded-full blur-2xl pointer-events-none transition-all duration-300",
                voice.isListening ? "bg-danger/35 scale-110" : "bg-primary/30"
              )}
            />
            {voice.isListening && (
              <span className="absolute h-24 w-24 rounded-full border-2 border-danger/45 animate-ping pointer-events-none" />
            )}
            <button
              type="button"
              onClick={handleTapSpeak}
              disabled={analyzing}
              aria-label={
                voice.isListening ? "Stop listening" : "Tap and speak transaction"
              }
              className={cn(
                "relative z-10 flex h-24 w-24 flex-col items-center justify-center rounded-full transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                voice.isListening
                  ? "bg-danger text-white shadow-[0_0_36px_rgba(217,75,75,0.5)] scale-105"
                  : "bg-gradient-to-br from-[#FFE07D] via-[#E5AC18] to-[#C9930D] text-[#1A1812] shadow-[0_0_38px_rgba(229,172,24,0.45)] hover:scale-105"
              )}
            >
              {analyzing ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : voice.isListening ? (
                <MicOff className="h-7 w-7" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </button>
          </div>

          <div className="space-y-1">
            <p className="text-sm font-semibold">
              {analyzing
                ? "Preparing preview..."
                : voice.isListening
                ? "Listening... Tap when done"
                : "Tap & Speak Transaction"}
            </p>
            <p className="text-xs text-secondary-text">
              e.g. &ldquo;Paid 12,500 for AWS hosting via UPI&rdquo;
            </p>
            {voice.voiceError && (
              <p className="text-xs font-medium text-warning pt-1">
                {voice.voiceError}
              </p>
            )}
          </div>

          {/* Single Compact Natural Input + Analyze Inline */}
          <div className="w-full flex items-center gap-2">
            <Input
              id="voice-tx-transcript"
              value={displayedTranscript}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder='Or type naturally, e.g. "Received 45,000 for consulting"'
              onKeyDown={(e) => {
                if (e.key === "Enter" && displayedTranscript.trim() && !analyzing) {
                  e.preventDefault();
                  void analyzeTranscript(displayedTranscript);
                }
              }}
            />
            <Button
              type="button"
              disabled={analyzing || !displayedTranscript.trim()}
              onClick={() => void analyzeTranscript(displayedTranscript)}
              className="shrink-0"
            >
              <Sparkles className="h-4 w-4" />
              <span>{analyzing ? "Parsing..." : "Analyze & Preview"}</span>
            </Button>
          </div>

          {parseError && (
            <p className="text-xs text-danger self-start">{parseError}</p>
          )}
        </div>
      ) : (
        /* Transparent Review Before Saving Step */
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onConfirmedSave({
              type: rType,
              amount: rAmount,
              category: rCategory,
              description: rDescription,
              date: rDate,
              paymentMethod: rMethod,
              notes: rNotes,
              recurring: { enabled: rRecurring, frequency: rFrequency },
            });
          }}
          className="space-y-3.5"
        >
          <div className="rounded-xl border border-primary/30 bg-primary-soft/20 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <CheckCircle2 className="h-4 w-4 text-primary-text" />
                <span>Review Before Saving to Ledger</span>
              </div>
              <Badge variant="default" className="text-[10px]">
                {parserMode === "gemini" ? "Google Gemini" : "Smart Parser"}
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg bg-surface/90 border border-border px-3 py-2">
              <p className="text-xs font-medium truncate">{rDescription}</p>
              <div className="flex items-center gap-2 shrink-0">
                <Badge
                  variant={
                    rType === "income"
                      ? "success"
                      : rType === "expense" || rType === "refund"
                      ? "danger"
                      : "secondary"
                  }
                  className="capitalize text-[10px]"
                >
                  {rType}
                </Badge>
                <span
                  className={cn(
                    "text-sm font-bold tabular-nums",
                    rType === "income"
                      ? "text-success"
                      : rType === "expense" || rType === "refund"
                      ? "text-danger"
                      : "text-foreground"
                  )}
                >
                  {previewAmountMinor !== null
                    ? `${rType === "income" ? "+" : rType === "expense" || rType === "refund" ? "-" : ""}${formatMoney(
                        previewAmountMinor,
                        currency
                      )}`
                    : "Enter amount"}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-secondary-text">
              Nothing is saved until you click{" "}
              <strong className="text-foreground">Confirm & Save to Ledger</strong>.
            </p>
          </div>

          {warnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-warning/35 bg-warning-soft px-3 py-2 text-xs text-warning">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{warnings.join(" ")}</span>
            </div>
          )}

          {/* Editable Reviewed Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mode === "all" && (
              <div className="space-y-1">
                <Label>Type</Label>
                <Select
                  value={rType}
                  onValueChange={(v) => setRType(v as LedgerItem["type"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="income">Income</SelectItem>
                    <SelectItem value="expense">Expense</SelectItem>
                    <SelectItem value="transfer">Transfer</SelectItem>
                    <SelectItem value="refund">Refund</SelectItem>
                    <SelectItem value="adjustment">Adjustment</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="voice-review-amount">Amount ({currency})</Label>
              <Input
                id="voice-review-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={rAmount}
                onChange={(e) => setRAmount(e.target.value)}
                placeholder="0.00"
              />
            </div>

            <div className="space-y-1">
              <Label>Category</Label>
              <Select value={rCategory} onValueChange={setRCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categoryChoices.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Date</Label>
              <Input
                type="date"
                required
                value={rDate}
                onChange={(e) => setRDate(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="voice-review-desc">Description</Label>
              <Input
                id="voice-review-desc"
                required
                value={rDescription}
                onChange={(e) => setRDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label>Payment Method</Label>
              <Select
                value={rMethod}
                onValueChange={(v) =>
                  setRMethod(v as LedgerItem["paymentMethod"])
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <span className="text-xs font-medium">Recurring transaction</span>
            <div className="flex items-center gap-2">
              {rRecurring && (
                <Select
                  value={rFrequency}
                  onValueChange={(v) =>
                    setRFrequency(
                      v as "weekly" | "monthly" | "quarterly" | "yearly"
                    )
                  }
                >
                  <SelectTrigger className="h-7 w-28 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              )}
              <Switch checked={rRecurring} onCheckedChange={setRRecurring} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setReviewReady(false);
                voice.resetTranscript();
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Speak Again
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCancel}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving || previewAmountMinor === null}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Confirm & Save to Ledger"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
