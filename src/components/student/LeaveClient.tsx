'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { StudentShell } from './StudentShell';
import { Suitcase } from '@/components/art/Suitcase';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { addDays, diffDays, formatShortDate } from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';
import type { Meal } from '@/server/types';
import { applyLeaveAction, toggleMealAction } from '@/app/(student)/actions';

interface LeaveItem {
  date: string;
  meal: Meal;
  markedBy: 'student' | 'admin';
  canCancel: boolean;
}

export function LeaveClient({
  lang,
  today,
  items,
}: {
  lang: Lang;
  today: string;
  items: LeaveItem[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 2));
  const [mealChoice, setMealChoice] = useState<'both' | Meal>('both');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (from < today) {
      setError(t(lang, 'Pick today or a later day.'));
      return;
    }
    if (to < from) {
      setError(t(lang, 'The end date must be on or after the start date.'));
      return;
    }
    if (diffDays(from, to) > 60) {
      setError(t(lang, 'Choose 60 days or fewer.'));
      return;
    }

    const meals: Meal[] =
      mealChoice === 'both' ? ['lunch', 'dinner'] : [mealChoice];

    const res = await applyLeaveAction({ from, to, meals });
    if (!res.ok) {
      if (res.code === 'DEADLINE_PASSED') {
        setError(t(lang, 'The deadline for these meals has passed.'));
      } else {
        setError(t(lang, 'Choose 60 days or fewer.'));
      }
      return;
    }

    const msg =
      res.changed === 1
        ? t(lang, '{n} meal marked absent', { n: res.changed })
        : t(lang, '{n} meals marked absent', { n: res.changed });
    showToast(msg);
    startTransition(() => router.refresh());
  };

  const handleCancel = async (date: string, meal: Meal) => {
    const res = await toggleMealAction({ date, meal, absent: false });
    if (!res.ok) {
      showToast(t(lang, 'The deadline for this meal has passed.'));
      router.refresh();
      return;
    }
    showToast(
      t(lang, 'Absence cancelled for {d}', { d: formatShortDate(date, lang) })
    );
    startTransition(() => router.refresh());
  };

  return (
    <StudentShell lang={lang}>
      <div className="flex items-center justify-between gap-4 pt-3">
        <div>
          <h1 className="wide-h1">{t(lang, 'Going away?')}</h1>
          <p className="text-[var(--soft)] mt-1">
            {t(lang, 'Mark many days at once.')}
          </p>
        </div>
        <Suitcase />
      </div>

      <div className="grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px] items-start">
        <Card>
          <form onSubmit={handleSubmit} className="grid gap-3.5">
            <label className="grid gap-1 font-medium">
              {t(lang, 'From')}
              <input
                type="date"
                min={today}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                required
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>

            <label className="grid gap-1 font-medium">
              {t(lang, 'To')}
              <input
                type="date"
                min={from}
                value={to}
                onChange={(e) => setTo(e.target.value)}
                required
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>

            <div className="grid gap-1">
              <span className="font-medium">{t(lang, 'Meals')}</span>
              <Segmented
                ariaLabel={t(lang, 'Meals')}
                value={mealChoice}
                onChange={setMealChoice}
                options={[
                  { value: 'both', label: t(lang, 'Both') },
                  { value: 'lunch', label: t(lang, 'Lunch') },
                  { value: 'dinner', label: t(lang, 'Dinner') },
                ]}
              />
            </div>

            {error && (
              <p className="text-[var(--red)] font-medium" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" variant="primary" disabled={isPending}>
              {t(lang, 'Mark absent for these days')}
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3">{t(lang, 'Your upcoming absences')}</h2>
          {items.length === 0 ? (
            <p className="text-[var(--soft)]">
              {t(lang, 'None. You are counted present for every meal.')}
            </p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {items.map((item) => (
                <div
                  key={`${item.date}|${item.meal}`}
                  className="py-2.5 flex items-center justify-between gap-2.5 flex-wrap"
                >
                  <div>
                    <div className="font-medium">
                      {formatShortDate(item.date, lang)} ·{' '}
                      {t(lang, item.meal === 'lunch' ? 'Lunch' : 'Dinner')}
                    </div>
                    {item.markedBy === 'admin' && (
                      <div className="text-[13px] text-[var(--soft)]">
                        {t(lang, 'Marked by admin')}
                      </div>
                    )}
                  </div>
                  {item.canCancel ? (
                    <Button
                      onClick={() => handleCancel(item.date, item.meal)}
                      disabled={isPending}
                    >
                      {t(lang, 'Cancel')}
                    </Button>
                  ) : (
                    <span className="tag">{t(lang, 'Locked')}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </StudentShell>
  );
}
