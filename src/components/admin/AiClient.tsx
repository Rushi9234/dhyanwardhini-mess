'use client';

import { useState } from 'react';
import { AdminShell } from './AdminShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { t, type Lang } from '@/lib/i18n';
import { askAdminAiAction } from '@/app/admin/actions';

interface ChatMsg {
  who: 'user' | 'ai';
  text: string;
}

const QUICK_PROMPTS = [
  'Was Rushikesh present today for lunch or dinner?',
  'Kitne paishe aur kiski fee pending hai?',
  'Today attendance summary & tomorrow expected count',
];

export function AiClient({ lang }: { lang: Lang }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (preset?: string) => {
    const q = (preset ?? input).trim();
    if (!q || busy) return;
    if (!preset) setInput('');
    setMessages((prev) => [...prev, { who: 'user', text: q }]);
    setBusy(true);
    try {
      const res = await askAdminAiAction(q, lang);
      if (res.ok) {
        setMessages((prev) => [...prev, { who: 'ai', text: res.answer }]);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminShell lang={lang}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="wide-h1">{t(lang, 'AI Assistant')}</h1>
        <span className="inline-block rounded-[8px] px-3 py-1 text-[13px] font-bold bg-[#e8f5e9] text-[#2f7d32]">
          {t(lang, 'Read-only · Admin only')}
        </span>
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
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t(lang, 'Ask in English, Hindi, or Marathi...')}
            disabled={busy}
            className="flex-1 min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
          />
          <Button type="submit" variant="primary" disabled={busy}>
            {t(lang, 'Ask')}
          </Button>
        </form>
      </Card>
    </AdminShell>
  );
}
