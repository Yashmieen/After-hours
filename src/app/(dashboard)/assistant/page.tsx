"use client";

import * as React from "react";
import {
  Bot,
  History,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVoiceAssistant } from "@/hooks/use-voice-assistant";
import { apiFetch } from "@/lib/utils/api-client";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils/cn";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  structuredFacts?: Array<{ label: string; value: string }>;
  sourceReferences?: string[];
  mode?: "llm" | "deterministic";
  createdAt?: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  lastMessageAt: string;
}

const STARTER_CHIPS = [
  "How much profit did I make this month?",
  "Summarize my latest transactions",
  "Give me strategic CFO advice",
];

function renderFormattedText(raw: string): React.ReactNode {
  const cleanBody = raw.split(/\n---\n/)[0].trim();
  const lines = cleanBody.split("\n");

  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, partIdx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={partIdx} className="font-semibold text-foreground">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={partIdx}>{part}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export default function AssistantPage() {
  const { toast } = useToast();
  const voice = useVoiceAssistant({ defaultTtsEnabled: true, context: "cfo" });
  const [conversations, setConversations] = React.useState<ConversationSummary[]>([]);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [activeConvId, setActiveConvId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const bottomRef = React.useRef<HTMLDivElement>(null);

  const loadConversations = React.useCallback(async () => {
    try {
      const res = await apiFetch<{ conversations: ConversationSummary[] }>(
        "/api/ai/conversations"
      );
      setConversations(res.conversations);
    } catch {
      // ignore initial empty state
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadConversations();
    }, 0);
    return () => clearTimeout(t);
  }, [loadConversations]);

  const openConversation = async (id: string) => {
    try {
      const res = await apiFetch<{
        conversation: ConversationSummary;
        messages: ChatMessage[];
      }>(`/api/ai/conversations/${id}`);
      setActiveConvId(res.conversation.id);
      setMessages(res.messages);
      setHistoryOpen(false);
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Could not load conversation",
        variant: "error",
      });
    }
  };

  const deleteConversation = async (id: string) => {
    try {
      await apiFetch(`/api/ai/conversations/${id}`, { method: "DELETE" });
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
      await loadConversations();
    } catch {
      // ignore
    }
  };

  const sendQuestion = async (questionText: string, speakResponse = false) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;

    voice.stopSpeaking();
    const optimisticUserMsg: ChatMessage = {
      id: `tmp-${crypto.randomUUID()}`,
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await apiFetch<{
        conversationId: string;
        message: ChatMessage;
      }>("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: trimmed,
          conversationId: activeConvId || undefined,
        }),
      });

      setActiveConvId(res.conversationId);
      setMessages((prev) => [...prev, res.message]);
      if (speakResponse || voice.ttsEnabled) {
        voice.speak(res.message.content);
      }
      await loadConversations();
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      toast({
        title: "Assistant error",
        description: err instanceof Error ? err.message : "Unable to answer right now",
        variant: "error",
      });
    } finally {
      setSending(false);
    }
  };

  const handleTapSpeak = () => {
    if (voice.isListening) {
      voice.stopListening();
      return;
    }
    voice.startListening((spoken) => {
      void sendQuestion(spoken, true);
    });
  };

  const liveComposerValue = voice.isListening
    ? [voice.transcript, voice.interimTranscript].filter(Boolean).join(" ") || input
    : input;

  return (
    <div className="relative flex flex-col h-[calc(100vh-8.5rem)] min-h-[540px] max-w-4xl mx-auto">
      {/* Slim Top Controls */}
      <div className="flex items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setHistoryOpen((v) => !v)}
            className="gap-1.5 text-xs text-secondary-text hover:text-foreground"
          >
            <History className="h-4 w-4" />
            <span>
              History{conversations.length > 0 ? ` (${conversations.length})` : ""}
            </span>
          </Button>
          <span className="text-xs font-medium text-secondary-text">
            AI CFO Assistant
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (voice.isSpeaking) {
                voice.stopSpeaking();
              } else {
                voice.setTtsEnabled(!voice.ttsEnabled);
              }
            }}
            className="h-8 gap-1.5 text-xs"
          >
            {voice.ttsEnabled ? (
              <Volume2 className="h-4 w-4 text-primary-text" />
            ) : (
              <VolumeX className="h-4 w-4 text-secondary-text" />
            )}
            <span className="hidden sm:inline">
              {voice.isSpeaking
                ? "Stop Audio"
                : voice.ttsEnabled
                ? "Voice On"
                : "Muted"}
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              voice.stopSpeaking();
              setActiveConvId(null);
              setMessages([]);
            }}
            className="h-8 text-xs"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>New Chat</span>
          </Button>
        </div>
      </div>

      {/* Collapsible History Drawer */}
      {historyOpen && (
        <div className="mb-3 rounded-2xl border border-border bg-surface/95 p-3 shadow-md max-h-56 overflow-y-auto space-y-1.5">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary-text">
              Saved Conversations
            </span>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-secondary-text hover:text-foreground cursor-pointer"
              aria-label="Close history"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="px-1 py-2 text-xs text-secondary-text">
              No saved chats yet. Ask your AI CFO below to begin.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={cn(
                  "group flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors",
                  activeConvId === conv.id
                    ? "bg-primary-soft text-primary-text font-medium"
                    : "hover:bg-muted text-foreground"
                )}
              >
                <button
                  type="button"
                  onClick={() => openConversation(conv.id)}
                  className="flex-1 truncate text-left cursor-pointer"
                >
                  {conv.title}
                </button>
                <button
                  type="button"
                  onClick={() => deleteConversation(conv.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 text-secondary-text hover:text-danger cursor-pointer"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Main Clean Chat Canvas */}
      <div className="flex-1 overflow-y-auto px-1 sm:px-3 py-2 space-y-5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center space-y-6 py-4">
            {/* True Circular Glowing Tap & Speak Orb */}
            <div className="relative flex items-center justify-center">
              <div
                className={cn(
                  "absolute h-36 w-36 rounded-full blur-2xl pointer-events-none transition-all duration-300",
                  voice.isListening ? "bg-danger/35 scale-110" : "bg-primary/30"
                )}
              />
              {voice.isListening && (
                <span className="absolute h-24 w-24 rounded-full border-2 border-danger/45 animate-ping pointer-events-none" />
              )}
              <button
                type="button"
                onClick={handleTapSpeak}
                disabled={sending}
                aria-label={
                  voice.isListening ? "Stop voice input" : "Tap and speak to AI CFO"
                }
                className={cn(
                  "relative z-10 flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  voice.isListening
                    ? "border-danger/60 bg-danger text-white shadow-[0_0_38px_rgba(217,75,75,0.5)] scale-105"
                    : "border-primary/50 bg-gradient-to-br from-[#FFE07D] via-[#E5AC18] to-[#C9930D] text-[#1A1812] shadow-[0_0_45px_rgba(229,172,24,0.48)] hover:scale-105"
                )}
              >
                {voice.isListening ? (
                  <MicOff className="h-7 w-7" />
                ) : (
                  <Mic className="h-7 w-7" />
                )}
                <span className="mt-1 text-[9px] font-bold uppercase tracking-wider">
                  {voice.isListening ? "Listening" : "Tap & Speak"}
                </span>
              </button>
            </div>

            <div className="space-y-1.5 max-w-md">
              <h2 className="text-lg font-semibold tracking-tight flex items-center justify-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary-text" />
                Ask your AI CFO
              </h2>
              <p className="text-xs text-secondary-text">
                Speak or type about income, expenses, transactions, cash forecast, or
                CFO advice.
              </p>
              {voice.voiceError && (
                <p className="text-xs font-medium text-warning pt-1">
                  {voice.voiceError}
                </p>
              )}
            </div>

            {/* 3 Minimal Pill Suggestions */}
            <div className="flex flex-wrap items-center justify-center gap-2 max-w-xl">
              {STARTER_CHIPS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendQuestion(q)}
                  className="rounded-full border border-border bg-surface/80 px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-primary hover:bg-primary-soft/45 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "flex gap-3",
                m.role === "user" ? "justify-end" : "justify-start"
              )}
            >
              {m.role === "assistant" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary-text mt-0.5">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div
                className={cn(
                  "max-w-[82%] rounded-2xl px-4 py-3 text-sm space-y-2.5",
                  m.role === "user"
                    ? "bg-primary text-primary-foreground font-medium rounded-br-md shadow-xs"
                    : "bg-surface border border-border/80 text-foreground rounded-bl-md"
                )}
              >
                <div className="leading-relaxed text-xs sm:text-sm">
                  {m.role === "assistant"
                    ? renderFormattedText(m.content)
                    : m.content}
                </div>

                {m.role === "assistant" &&
                  m.structuredFacts &&
                  m.structuredFacts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.structuredFacts.slice(0, 4).map((f) => (
                        <span
                          key={f.label}
                          className="rounded-full border border-border bg-background/80 px-2.5 py-0.5 text-[11px]"
                        >
                          <span className="text-secondary-text">{f.label}: </span>
                          <strong className="tabular-nums">{f.value}</strong>
                        </span>
                      ))}
                    </div>
                  )}

                {m.role === "assistant" && voice.isSpeechSupported && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => voice.speak(m.content)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-text hover:underline cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" />
                      Listen
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex items-center gap-2.5 text-xs text-secondary-text pl-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary-text">
              <Bot className="h-3.5 w-3.5 animate-pulse" />
            </div>
            <span>Analyzing verified financial records...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Sleek Single-Pill Bottom Chat & Voice Composer */}
      <div className="pt-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="flex items-center gap-2 rounded-full border border-border bg-surface px-2 py-1.5 shadow-sm focus-within:border-primary/60 transition-colors"
        >
          <button
            type="button"
            onClick={handleTapSpeak}
            disabled={sending}
            aria-label={voice.isListening ? "Stop listening" : "Tap & Speak"}
            title={voice.isListening ? "Stop listening" : "Tap & Speak"}
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all cursor-pointer",
              voice.isListening
                ? "bg-danger text-white shadow-[0_0_16px_rgba(217,75,75,0.45)] animate-pulse"
                : "bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs"
            )}
          >
            {voice.isListening ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>

          <input
            type="text"
            value={liveComposerValue}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              voice.isListening
                ? "Listening... speak clearly"
                : "Ask about income, expenses, transactions, or advice..."
            }
            disabled={sending}
            className="flex-1 bg-transparent px-1.5 text-xs sm:text-sm outline-none placeholder:text-secondary-text"
          />

          <Button
            type="submit"
            size="sm"
            disabled={sending || !input.trim()}
            className="h-9 rounded-full px-4 shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ask</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
