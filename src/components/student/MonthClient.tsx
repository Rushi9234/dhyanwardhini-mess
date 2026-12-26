'use client';

import Link from 'next/link';
import { StudentShell } from './StudentShell';
import { Card } from '@/components/ui/Card';
import { formatDate } from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';

interface MonthDay {
  date: string;
  dayNumber: number;
  lunch: 'present' | 'absent' | 'none';
  dinner: 'present' | 'absent' | 'none';
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function MonthClient({
  lang,
  monthOffset,
  labelDate,
  leadingEmpty,
  days,
  presentCount,
  absentCount,
}: {
  lang: Lang;
  monthOffset: number;
  labelDate: string;
  leadingEmpty: number;
  days: MonthDay[];
  presentCount: number;
  absentCount: number;
}) {
  const dotClass = (meal: 'lunch' | 'dinner', status: 'present' | 'absent' | 'none') => {
    const base = meal === 'lunch' ? 'cal-dot cal-dot-lunch' : 'cal-dot cal-dot-dinner';
    if (status === 'absent') return `${base} cal-dot-absent`;
    if (status === 'none') return `${base} cal-dot-none`;
    return base;
  };

  return (
    <StudentShell lang={lang}>
      <div className="pt-3 flex items-center justify-between gap-2.5 flex-wrap">
        <h1 className="wide-h1">
          {formatDate(labelDate, lang, { month: 'long', year: 'numeric' })}
        </h1>
        <div className="flex items-center gap-2">
          <Link
            href={`/month?m=${monthOffset - 1}`}
            aria-label={t(lang, 'Previous month')}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-3 rounded-[10px] bg-[var(--steel)] font-bold no-underline text-[var(--ink)]"
          >
            ◀
          </Link>
          <Link
            href={`/month?m=${monthOffset + 1}`}
            aria-label={t(lang, 'Next month')}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-3 rounded-[10px] bg-[var(--steel)] font-bold no-underline text-[var(--ink)]"
          >
            ▶
          </Link>
        </div>
      </div>

      <Card>
        <div className="cal-grid">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1 font-medium text-[var(--soft)]">
              {t(lang, w)}
            </div>
          ))}
          {Array.from({ length: leadingEmpty }, (_, idx) => (
            <div key={`empty-${idx}`} />
          ))}
          {days.map((d) => (
            <div key={d.date} className="cal-cell">
              <div className="font-medium leading-tight">{d.dayNumber}</div>
              <div className="mt-0.5">
                <i className={dotClass('lunch', d.lunch)} />
                <i className={dotClass('dinner', d.dinner)} />
              </div>
            </div>
          ))}
        </div>

        <p className="text-[var(--soft)] text-[14px] mt-3">
          {t(
            lang,
            'First dot is lunch, second is dinner. A red ring means absent, grey means not counted yet.'
          )}
        </p>
      </Card>

      <Card>
        <h2 className="mb-1">{t(lang, 'Meals so far')}</h2>
        <p className="text-[20px] font-bold">
          <span>{t(lang, '{n} present,', { n: presentCount })}</span>{' '}
          <span className="text-[var(--red)]">
            {t(lang, '{n} absent', { n: absentCount })}
          </span>
        </p>
      </Card>
    </StudentShell>
  );
}
