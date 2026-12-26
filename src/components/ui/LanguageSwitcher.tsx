'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { LANGS, LANG_LABELS, t, type Lang } from '@/lib/i18n';

export function LanguageSwitcher({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleChange = async (nextLang: Lang) => {
    await fetch('/api/v1/lang', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: nextLang }),
    });
    startTransition(() => {
      router.refresh();
    });
  };

  return (
    <select
      aria-label={t(lang, 'Language')}
      value={lang}
      disabled={isPending}
      onChange={(e) => handleChange(e.target.value as Lang)}
      className="min-h-[44px] px-2.5 py-1.5 rounded-[10px] border border-[#2a0f1230] bg-[#2a0f1218] text-[var(--on)] font-medium text-[16px] cursor-pointer w-auto"
    >
      {LANGS.map((code) => (
        <option key={code} value={code} className="bg-[var(--card)] text-[var(--ink)]">
          {LANG_LABELS[code]}
        </option>
      ))}
    </select>
  );
}
