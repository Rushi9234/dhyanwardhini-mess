'use client';

import { useRef, useState } from 'react';
import { AdminShell } from './AdminShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { t, type Lang } from '@/lib/i18n';
import { askAdminAiAction } from '@/app/admin/actions';

interface ChatMsg {
  who: 'user' | 'ai';
  text: string;
}

interface SpeechRecognitionResultLike {
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const QUICK_PROMPTS = [
  'Who is absent today?',
  'Kitne paishe aur kiski fee pending hai?',
  "Today's menu",
  'Guest meals summary',
  'How many students and admins?',
];

function langToSpeechLocale(lang: Lang): string {
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'mr') return 'mr-IN';
  return 'en-IN';
}

export function AiClient({ lang }: { lang: Lang }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(true);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const reqIdRef = useRef(0);

  const stopAll = () => {
    reqIdRef.current += 1;
    setBusy(false);
    if (recognitionRef.current && listening) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setListening(false);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    setSpeaking(false);
  };

  const detectVoiceLocale = (text: string): string => {
    if (/[\u0900-\u097F]/.test(text)) {
      if (/[ळॲऑ]|आहे|आहेत|किती|गैरहजर|विद्यार्थी|जेवण|दुपार|रात्री|पाहुण्यांचे|अहवाल|थकीत/.test(text)) {
        return 'mr-IN';
      }
      return 'hi-IN';
    }
    if (/[a-zA-Z]/.test(text)) return 'en-IN';
    return langToSpeechLocale(lang);
  };

  const speakText = (text: string) => {
    if (!speakEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = detectVoiceLocale(text);
      utter.rate = 1.0;
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeaking(false);
    }
  };

  const send = async (preset?: string) => {
    const q = (preset ?? input).trim();
    if (!q || busy) return;
    if (!preset) setInput('');
    const myReqId = ++reqIdRef.current;
    setMessages((prev) => [...prev, { who: 'user', text: q }]);
    setBusy(true);
    try {
      const res = await askAdminAiAction(q, lang);
      if (myReqId !== reqIdRef.current) return;
      if (res.ok) {
        setMessages((prev) => [...prev, { who: 'ai', text: res.answer }]);
        speakText(res.answer);
      }
    } finally {
      if (myReqId === reqIdRef.current) {
        setBusy(false);
      }
    }
  };

  const toggleMic = () => {
    if (typeof window === 'undefined') return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setMessages((prev) => [
        ...prev,
        { who: 'ai', text: t(lang, 'Voice input is not supported in this browser.') },
      ]);
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }

    const recognition = new Ctor();
    recognition.lang = langToSpeechLocale(lang);
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInput(transcript);
        void send(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    setListening(true);
    recognition.start();
  };

  return (
    <AdminShell lang={lang}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="wide-h1">{t(lang, 'AI Assistant')}</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {(speaking || busy || listening) && (
            <button
              type="button"
              onClick={stopAll}
              className="min-h-[36px] px-3 py-1 rounded-[8px] bg-[var(--red)] text-white text-[13px] font-bold cursor-pointer"
            >
              ■ {t(lang, 'Stop')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSpeakEnabled((v) => {
                if (v && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  setSpeaking(false);
                }
                return !v;
              });
            }}
            className="min-h-[36px] px-3 py-1 rounded-[8px] border border-[var(--line)] bg-[var(--card)] text-[13px] font-bold cursor-pointer"
          >
            {speakEnabled ? t(lang, 'Voice reply: ON') : t(lang, 'Voice reply: OFF')}
          </button>
          <span className="inline-block rounded-[8px] px-3 py-1 text-[13px] font-bold bg-[#e8f5e9] text-[#2f7d32]">
            {t(lang, 'Read-only · Admin only')}
          </span>
        </div>
      </div>

      <Card className="grid gap-3.5">
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => void send(qp)}
              className="min-h-[38px] px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--steel)] text-[14px] font-medium cursor-pointer text-left hover:border-[var(--sun)]"
            >
              {qp}
            </button>
          ))}
        </div>

        <div className="min-h-[240px] max-h-[420px] overflow-y-auto grid gap-2.5 p-3 rounded-[12px] border border-[var(--line)] bg-[var(--bg)] content-start">
          {messages.length === 0 ? (
            <p className="text-[var(--soft)] text-[15px]">
              {t(lang, 'Ask in English, Hindi, or Marathi...')}
            </p>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={`p-3 rounded-[12px] text-[15px] whitespace-pre-line max-w-[92%] ${
                  m.who === 'user'
                    ? 'bg-[var(--btn)] text-[var(--onbtn)] justify-self-end'
                    : 'bg-[var(--card)] border border-[var(--line)] justify-self-start'
                }`}
              >
                {m.text}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="flex gap-2"
        >
          <button
            type="button"
            onClick={toggleMic}
            disabled={busy}
            aria-label={t(lang, listening ? 'Stop listening' : 'Speak question')}
            title={t(lang, listening ? 'Stop listening' : 'Speak question')}
            className={`min-h-[44px] min-w-[44px] rounded-[10px] border font-bold cursor-pointer flex items-center justify-center shrink-0 ${
              listening
                ? 'bg-[var(--red)] text-white border-[var(--red)] animate-pulse'
                : 'bg-[var(--steel)] text-[var(--ink)] border-[var(--line)]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              listening
                ? t(lang, 'Listening...')
                : t(lang, 'Ask in English, Hindi, or Marathi...')
            }
            disabled={busy}
            className="flex-1 min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
          />
          {speaking || busy ? (
            <Button type="button" variant="warn" onClick={stopAll}>
              ■ {t(lang, 'Stop')}
            </Button>
          ) : (
            <Button type="submit" variant="primary" disabled={busy}>
              {t(lang, 'Ask')}
            </Button>
          )}
        </form>
      </Card>
    </AdminShell>
  );
}
