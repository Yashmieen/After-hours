"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { normalizeFinancialTranscript } from "@/lib/utils/voice-autocorrect";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const emptySubscribe = () => () => {};

function useHasBrowserSpeechRecognition() {
  return useSyncExternalStore(
    emptySubscribe,
    () => getSpeechRecognitionCtor() !== null,
    () => false
  );
}

function useHasSpeechSynthesis() {
  return useSyncExternalStore(
    emptySubscribe,
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => false
  );
}

function formatIndianGroupedSpeech(amountInt: number): string {
  if (amountInt === 0) return "zero";
  if (!Number.isFinite(amountInt) || amountInt >= 1_000_000_000_00) {
    return String(amountInt);
  }
  const parts: string[] = [];
  let rem = Math.floor(amountInt);

  const crores = Math.floor(rem / 10_000_000);
  if (crores > 0) {
    parts.push(`${crores} crore`);
    rem %= 10_000_000;
  }
  const lakhs = Math.floor(rem / 100_000);
  if (lakhs > 0) {
    parts.push(`${lakhs} lakh`);
    rem %= 100_000;
  }
  const thousands = Math.floor(rem / 1000);
  if (thousands > 0) {
    parts.push(`${thousands} thousand`);
    rem %= 1000;
  }
  if (rem > 0) {
    parts.push(String(rem));
  }
  return parts.join(" ");
}

function speakCurrencyValue(
  symbol: string,
  rawNumber: string,
  majorSingular: string,
  majorPlural: string,
  minorPlural: string
): string {
  const normalized = rawNumber.replace(/,/g, "");
  const [intRaw, decRaw = ""] = normalized.split(".");
  const intVal = Number.parseInt(intRaw || "0", 10);
  const decVal = Number.parseInt(decRaw.padEnd(2, "0").slice(0, 2) || "0", 10);

  if (intVal === 0 && decVal === 0) {
    return `zero ${majorPlural}`;
  }

  const spokenInt =
    symbol === "₹" ? formatIndianGroupedSpeech(intVal) : String(intVal);
  const unit = intVal === 1 ? majorSingular : majorPlural;

  if (decVal === 0) {
    return `${spokenInt} ${unit}`;
  }
  if (intVal === 0) {
    return `${decVal} ${minorPlural}`;
  }
  return `${spokenInt} ${unit} and ${decVal} ${minorPlural}`;
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .split(/\n---\n/)[0]
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/#+\s+/g, "")
    .replace(/₹\s*([\d,]+(?:\.\d+)?)/g, (_, num: string) =>
      speakCurrencyValue("₹", num, "rupee", "rupees", "paise")
    )
    .replace(/\$\s*([\d,]+(?:\.\d+)?)/g, (_, num: string) =>
      speakCurrencyValue("$", num, "dollar", "dollars", "cents")
    )
    .replace(/€\s*([\d,]+(?:\.\d+)?)/g, (_, num: string) =>
      speakCurrencyValue("€", num, "euro", "euros", "cents")
    )
    .replace(/£\s*([\d,]+(?:\.\d+)?)/g, (_, num: string) =>
      speakCurrencyValue("£", num, "pound", "pounds", "pence")
    )
    .replace(/\b0+(?:\.0+)?%/g, "zero percent")
    .replace(/\b(\d+)\.00\b/g, (_, num: string) =>
      Number.parseInt(num, 10) === 0 ? "zero" : num
    )
    .replace(/\b0+(?:\.0+)?\b/g, (match: string) =>
      Number(match) === 0 ? "zero" : match
    )
    .replace(/₹/g, "rupees ")
    .replace(/\$/g, "dollars ")
    .replace(/\n+/g, ". ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function useVoiceAssistant(options?: {
  lang?: string;
  defaultTtsEnabled?: boolean;
  context?: "transaction" | "cfo";
}) {
  const lang = options?.lang ?? "en-IN";
  const voiceContext = options?.context ?? "cfo";
  const isRecognitionSupported = useHasBrowserSpeechRecognition();
  const isSpeechSupported = useHasSpeechSynthesis();

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(options?.defaultTtsEnabled ?? true);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const finalBufferRef = useRef("");
  const onCompleteCallbackRef = useRef<((text: string) => void) | undefined>(
    undefined
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (rawText: string) => {
      if (
        !ttsEnabled ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        return;
      }
      const cleanText = stripMarkdownForSpeech(rawText);
      if (!cleanText) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = lang;
      utterance.rate = 1.02;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.startsWith("en") && /natural|google|aria|samantha|rishi/i.test(v.name)) ??
        voices.find((v) => v.lang.startsWith("en"));
      if (preferred) {
        utterance.voice = preferred;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [lang, ttsEnabled]
  );

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  const startListening = useCallback(
    (onFinalComplete?: (finalText: string) => void) => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          "Voice microphone recognition requires Chrome, Edge, or Safari. You can still type naturally below."
        );
        return;
      }

      stopSpeaking();
      finalBufferRef.current = "";
      setTranscript("");
      setInterimTranscript("");
      onCompleteCallbackRef.current = onFinalComplete;

      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = lang;

      recognition.onresult = (event) => {
        let finalText = finalBufferRef.current;
        let interim = "";

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript ?? "";
          if (event.results[i].isFinal) {
            finalText = `${finalText} ${piece}`.trim();
          } else {
            interim = `${interim} ${piece}`.trim();
          }
        }

        const normalizedFinal = normalizeFinancialTranscript(finalText, voiceContext);
        const normalizedInterim = normalizeFinancialTranscript(interim, voiceContext);
        finalBufferRef.current = normalizedFinal;
        setTranscript(normalizedFinal);
        setInterimTranscript(normalizedInterim);
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed") {
          setVoiceError(
            "Microphone permission was denied. Allow mic access in your browser bar or type below."
          );
        } else if (event.error === "no-speech") {
          setVoiceError("No speech detected. Tap the mic and speak clearly.");
        } else if (event.error !== "aborted") {
          setVoiceError(`Voice input paused (${event.error}). Try again or type below.`);
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript("");
        const captured = normalizeFinancialTranscript(
          finalBufferRef.current,
          voiceContext
        );
        if (captured && onCompleteCallbackRef.current) {
          const cb = onCompleteCallbackRef.current;
          onCompleteCallbackRef.current = undefined;
          cb(captured);
        }
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      try {
        recognition.start();
      } catch {
        setIsListening(false);
        setVoiceError("Could not start microphone capture. Please try again.");
      }
    },
    [lang, stopSpeaking, voiceContext]
  );

  const resetTranscript = useCallback(() => {
    finalBufferRef.current = "";
    setTranscript("");
    setInterimTranscript("");
    setVoiceError(null);
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    isRecognitionSupported,
    isSpeechSupported,
    isListening,
    isSpeaking,
    ttsEnabled,
    setTtsEnabled,
    transcript,
    interimTranscript,
    voiceError,
    startListening,
    stopListening,
    resetTranscript,
    speak,
    stopSpeaking,
  };
}
