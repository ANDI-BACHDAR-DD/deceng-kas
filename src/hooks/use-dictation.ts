"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** The part of the Web Speech API that this app uses. TypeScript doesn't know it yet, and Chrome still calls it by its old name. */
interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type Maker = new () => Recognition;
const maker = (): Maker | null => {
  const host = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
};
export type Tongue = "id-ID" | "en-US";
export type Dictation = { supported: boolean; listening: boolean; problem: string | null; start: (lang: Tongue) => void; stop: () => void };

const PROBLEMS: Record<string, string> = {
  "not-allowed": "Mikrofon belum diizinkan. Buka izin situs di browser, lalu coba lagi.", "service-not-allowed": "Browser ini tidak mengizinkan dikte di sini. Ketik saja kalimatnya.", network: "Dikte perlu internet. Mengetik tetap jalan tanpa internet.",
  "no-speech": "Tidak ada suara yang terdengar. Coba lagi lebih dekat ke mikrofon.", "audio-capture": "Mikrofon tidak ditemukan.", "language-not-supported": "Browser ini belum bisa mendengarkan bahasa itu.",
};

/** Listens until somebody stops it or falls silent, and hands over the whole text again and again while it grows. */
export function useDictation(onText: (text: string) => void): Dictation {
  const supported = useSyncExternalStore(() => () => undefined, () => maker() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef<Recognition | null>(null);
  const hand = useRef(onText);
  useEffect(() => {
    hand.current = onText;
  }, [onText]);
  useEffect(() => () => running.current?.abort(), []);

  const start = useCallback((lang: Tongue) => {
    const Recognizer = maker();
    if (!Recognizer) return;
    running.current?.abort();
    const recognition = new Recognizer();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = ({ results }) => hand.current(Array.from(results, (result) => result[0]?.transcript.trim() ?? "").filter(Boolean).join(" "));
    recognition.onerror = ({ error }) => {
      if (error !== "aborted") setProblem(PROBLEMS[error] ?? "Dikte berhenti. Coba lagi, atau ketik saja.");
    };
    recognition.onend = () => {
      if (running.current !== recognition) return;
      running.current = null;
      setListening(false);
    };
    running.current = recognition;
    setProblem(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      running.current = null;
      setProblem("Dikte tidak bisa dimulai. Coba lagi.");
    }
  }, []);
  const stop = useCallback(() => running.current?.stop(), []);
  return { supported, listening, problem, start, stop };
}
