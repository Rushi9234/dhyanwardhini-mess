'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell } from './AdminShell';
import { VegBasket } from '@/components/art/VegBasket';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { formatShortDate } from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';
import type { Meal } from '@/server/types';
import { saveMenuAction, toggleClosureAction } from '@/app/admin/actions';

export function MenuClient({
  lang,
  today,
  date,
  initialLunch,
  initialDinner,
  lunchClosed,
  dinnerClosed,
}: {
  lang: Lang;
  today: string;
  date: string;
  initialLunch: string;
  initialDinner: string;
  lunchClosed: boolean;
  dinnerClosed: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [lunch, setLunch] = useState(initialLunch);
  const [dinner, setDinner] = useState(initialDinner);
  const [notify, setNotify] = useState(true);

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveMenuAction({ date, lunch, dinner, notify });
    if (!res.ok) return;
    showToast(
      t(
        lang,
        notify ? 'Menu saved and students notified' : 'Menu saved'
      )
    );
    startTransition(() => router.refresh());
  };

  const handleToggleClosure = async (meal: Meal, currentlyClosed: boolean) => {
    const nextClosed = !currentlyClosed;
    const res = await toggleClosureAction({ date, meal, closed: nextClosed });
    if (!res.ok) return;

    const mealName = t(lang, meal === 'lunch' ? 'Lunch' : 'Dinner');
    showToast(
      t(lang, nextClosed ? '{x} closed on {d}' : '{x} open on {d}', {
        x: mealName,
        d: formatShortDate(date, lang),
      })
    );
    startTransition(() => router.refresh());
  };

  return (
    <AdminShell lang={lang}>
      <div className="flex items-center justify-between gap-4">
        <h1 className="wide-h1">{t(lang, 'Menu and holidays')}</h1>
        <VegBasket />
      </div>

      <div className="grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px] items-start">
        <Card>
          <form onSubmit={handleSaveMenu} className="grid gap-3">
            <label className="grid gap-1 font-medium">
              {t(lang, 'Date')}
              <input
                type="date"
                min={today}
                value={date}
                onChange={(e) => {
                  if (e.target.value) {
                    router.push(`/admin/menu?d=${e.target.value}`);
                  }
                }}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>

            <label className="grid gap-1 font-medium">
              {t(lang, 'Lunch')}
              <textarea
                rows={2}
                maxLength={300}
                value={lunch}
                onChange={(e) => setLunch(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>

            <label className="grid gap-1 font-medium">
              {t(lang, 'Dinner')}
              <textarea
                rows={2}
                maxLength={300}
                value={dinner}
                onChange={(e) => setDinner(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>

            <label className="flex items-center gap-2.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
                className="w-6 h-6 accent-[var(--red)]"
              />
              {t(lang, 'Notify every student')}
            </label>

            <Button type="submit" variant="primary" disabled={isPending}>
              {t(lang, 'Save menu')}
            </Button>
          </form>
        </Card>

        <Card className="grid gap-3">
          <h2>
            {t(lang, 'Close the mess on {d}', {
              d: formatShortDate(date, lang),
            })}
          </h2>
          <p className="text-[var(--soft)]">
            {t(lang, 'A closed meal is left out of attendance and charts.')}
          </p>

          <Button
            variant={lunchClosed ? 'warn' : 'default'}
            aria-pressed={lunchClosed}
            disabled={isPending}
            onClick={() => handleToggleClosure('lunch', lunchClosed)}
          >
            {lunchClosed
              ? t(lang, '{x} closed. Tap to open', { x: t(lang, 'Lunch') })
              : t(lang, 'Close lunch')}
          </Button>

          <Button
            variant={dinnerClosed ? 'warn' : 'default'}
            aria-pressed={dinnerClosed}
            disabled={isPending}
            onClick={() => handleToggleClosure('dinner', dinnerClosed)}
          >
            {dinnerClosed
              ? t(lang, '{x} closed. Tap to open', { x: t(lang, 'Dinner') })
              : t(lang, 'Close dinner')}
          </Button>
        </Card>
      </div>
    </AdminShell>
  );
}
