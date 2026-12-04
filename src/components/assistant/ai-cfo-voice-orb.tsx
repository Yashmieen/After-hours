"use client";

import * as React from "react";
import { Loader2, Mic, MicOff, Send, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVoiceAssistant } from "@/hooks/use-voice-assistant";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";

interface OrbReply {
  id: string;
  content: string;
  mode?: "llm" | "deterministic";
}

interface AskAiCfoVoiceOrbProps {
  open: boolean;
  onClose: () => void;
  userFirstName: string;
  businessName: string;
  currency: string;
  availableCashMinor: number;
  revenueMinor: number;
  expensesMinor: number;
  riskCount: number;
  greetingPrefix: string;
}

function cleanDisplayText(raw: string): string {
  return raw
    .split(/\n---\n/)[0]
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .trim();
}

export function AskAiCfoVoiceOrb({
  open,
  onClose,
  userFirstName,
  businessName,
  currency,
  availableCashMinor,
  greetingPrefix,
}: AskAiCfoVoiceOrbProps) {
  const voice = useVoiceAssistant({ defaultTtsEnabled: true });
  const [showTypeBox, setShowTypeBox] = React.useState(false);
  const [questionInput, setQuestionInput] = React.useState("");
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [thinking, setThinking] = React.useState(false);
  const [reply, setReply] = React.useState<OrbReply | null>(null);
  const [errorText, setErrorText] = React.useState("");

  const greetingText = React.useMemo(() => {
    const cash = formatMoney(availableCashMinor, currency);
    return `${greetingPrefix}, ${userFirstName}. Available cash for ${businessName} is ${cash}. Tap the bubble and ask me anything about your finances.`;
  }, [availableCashMinor, businessName, currency, greetingPrefix, userFirstName]);

  const greetedRef = React.useRef(false);

  React.useEffect(() => {
    if (open && !greetedRef.current) {
      greetedRef.current = true;
      const timer = window.setTimeout(() => {
        voice.speak(greetingText);
      }, 150);
      return () => window.clearTimeout(timer);
    }
    if (!open && greetedRef.current) {
      greetedRef.current = false;
      voice.stopListening();
      voice.stopSpeaking();
    }
  }, [open, greetingText, voice]);

  React.useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, onClose]);

  const askCfo = React.useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || thinking) return;

      setErrorText("");
      setQuestionInput("");
      setThinking(true);
      voice.stopSpeaking();

      try {
        const res = await apiFetch<{
          conversationId: string;
          message: OrbReply;
        }>("/api/ai/chat", {
          method: "POST",
          body: JSON.stringify({
            message: trimmed,
            conversationId: conversationId || undefined,
          }),
        });

        setConversationId(res.conversationId);
        setReply(res.message);
        voice.speak(res.message.content);
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : "Could not reach AI CFO right now."
        );
      } finally {
        setThinking(false);
      }
    },
    [conversationId, thinking, voice]
  );

  const handleOrbTap = () => {
    if (voice.isListening) {
      voice.stopListening();
      return;
    }
    if (voice.isSpeaking) {
      voice.stopSpeaking();
    }
    setErrorText("");
    voice.startListening((spoken) => {
      void askCfo(spoken);
    });
  };

  if (!open) return null;

  const orbState = voice.isListening
    ? "listening"
    : thinking
    ? "thinking"
    : voice.isSpeaking
    ? "speaking"
    : "idle";

  const liveTranscript = [voice.transcript, voice.interimTranscript]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personal AI CFO Live Voice Advisor"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/55 dark:bg-black/70 backdrop-blur-xl p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top-Right Minimal Audio & Close Icons */}
      <div className="fixed top-5 right-5 flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => {
            if (voice.isSpeaking) {
              voice.stopSpeaking();
            } else {
              voice.setTtsEnabled(!voice.ttsEnabled);
            }
          }}
          aria-label={voice.ttsEnabled ? "Mute voice output" : "Enable voice output"}
          className="h-9 w-9 rounded-full bg-surface/60 backdrop-blur-md"
        >
          {voice.ttsEnabled ? (
            <Volume2 className="h-4 w-4 text-primary-text" />
          ) : (
            <VolumeX className="h-4 w-4 text-secondary-text" />
          )}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close AI CFO voice overlay"
          className="h-9 w-9 rounded-full bg-surface/60 backdrop-blur-md"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Pure Center Floating Bubble */}
      <div className="w-full max-w-md flex flex-col items-center text-center space-y-6">
        <div className="relative flex items-center justify-center py-4">
          <div
            className={cn(
              "absolute h-56 w-56 rounded-full blur-3xl transition-all duration-500 pointer-events-none",
              orbState === "listening"
                ? "bg-danger/40 scale-110"
                : orbState === "speaking"
                ? "bg-primary/50 scale-115 animate-pulse"
                : orbState === "thinking"
                ? "bg-primary/40 scale-105 animate-pulse"
                : "bg-primary/30 scale-100"
            )}
          />
          {orbState !== "idle" && (
            <span
              className={cn(
                "absolute h-44 w-44 rounded-full border-2 animate-ping pointer-events-none",
                orbState === "listening"
                  ? "border-danger/40"
                  : "border-primary/40"
              )}
            />
          )}

          <button
            type="button"
            onClick={handleOrbTap}
            disabled={thinking}
            aria-label={
              voice.isListening ? "Stop listening" : "Tap and speak to AI CFO"
            }
            className={cn(
              "relative z-10 flex h-36 w-36 flex-col items-center justify-center rounded-full border transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              orbState === "listening"
                ? "border-danger/60 bg-danger/85 text-white shadow-[0_0_60px_rgba(217,75,75,0.55)] scale-105"
                : "border-primary/50 bg-gradient-to-br from-[#FFE07D]/90 via-[#E5AC18]/85 to-[#C9930D]/90 text-[#1A1812] shadow-[0_0_70px_rgba(229,172,24,0.58)] hover:scale-105"
            )}
          >
            {thinking ? (
              <Loader2 className="h-9 w-9 animate-spin" />
            ) : voice.isListening ? (
              <MicOff className="h-9 w-9" />
            ) : (
              <Mic className="h-9 w-9" />
            )}
            <span className="mt-1.5 text-[10px] font-bold uppercase tracking-wider">
              {thinking
                ? "Thinking"
                : voice.isListening
                ? "Listening"
                : voice.isSpeaking
                ? "Speaking"
                : "Tap & Speak"}
            </span>
          </button>
        </div>

        {/* Clean Unboxed Voice Caption */}
        <div className="space-y-2 max-h-[30vh] overflow-y-auto px-2">
          {liveTranscript && (
            <p className="text-xs font-medium text-primary-text">
              &ldquo;{liveTranscript}&rdquo;
            </p>
          )}

          <p className="text-sm sm:text-base font-medium leading-relaxed text-foreground whitespace-pre-wrap">
            {thinking
              ? "Reviewing your finances..."
              : reply
              ? cleanDisplayText(reply.content)
              : greetingText}
          </p>

          {(voice.voiceError || errorText) && (
            <p className="text-xs font-medium text-warning">
              {errorText || voice.voiceError}
            </p>
          )}
        </div>

        {/* Optional Minimal Type Toggle */}
        {!showTypeBox ? (
          <button
            type="button"
            onClick={() => setShowTypeBox(true)}
            className="text-xs text-secondary-text hover:text-foreground underline underline-offset-4 cursor-pointer"
          >
            Type a question
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askCfo(questionInput);
            }}
            className="flex w-full items-center gap-2 rounded-full border border-border/60 bg-surface/70 dark:bg-[#181816]/70 backdrop-blur-md p-1.5 pl-4"
          >
            <input
              type="text"
              autoFocus
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Ask about income, expenses, or advice..."
              disabled={thinking}
              className="flex-1 bg-transparent text-xs sm:text-sm outline-none placeholder:text-secondary-text"
            />
            <Button
              type="submit"
              size="sm"
              disabled={thinking || !questionInput.trim()}
              className="rounded-full h-8 px-4"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Ask</span>
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
