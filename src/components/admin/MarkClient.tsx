'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell } from './AdminShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { formatShortDate } from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';
import type { Meal } from '@/server/types';
import { adminMarkAction, previewMarkIdsAction } from '@/app/admin/actions';

export function MarkClient({
  lang,
  date,
  students,
  lunchAbsentIds,
  dinnerAbsentIds,
}: {
  lang: Lang;
  date: string;
  students: { id: number; name: string; room: string }[];
  lunchAbsentIds: number[];
  dinnerAbsentIds: number[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [rawIds, setRawIds] = useState('');
  const [mealChoice, setMealChoice] = useState<'both' | Meal>('both');
  const [gridMeal, setGridMeal] = useState<'both' | Meal>('lunch');
  const [preview, setPreview] = useState<{
    parsed: { id: number; name: string; room: string }[];
    missing: number[];
    bad: string[];
  }>({ parsed: [], missing: [], bad: [] });

  useEffect(() => {
    let active = true;
    const trimmed = rawIds.trim();
    if (!trimmed) return;
    const timer = setTimeout(async () => {
      const res = await previewMarkIdsAction(trimmed);
      if (active) setPreview(res);
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [rawIds]);

  const activePreview = rawIds.trim()
    ? preview
    : { parsed: [], missing: [], bad: [] };

  const lunchSet = new Set(lunchAbsentIds);
  const dinnerSet = new Set(dinnerAbsentIds);

  const handleBulkSubmit = async (absent: boolean) => {
    if (activePreview.parsed.length === 0) {
      showToast(t(lang, 'Enter at least one valid user ID.'));
      return;
    }
    const meals: Meal[] =
      mealChoice === 'both' ? ['lunch', 'dinner'] : [mealChoice];
    const res = await adminMarkAction({ rawIds, date, meals, absent });
    if (!res.ok) return;

    const doneCount = res.done.length;
    const missingCount = res.missing.length + res.bad.length;

    if (missingCount > 0) {
      showToast(
        t(
          lang,
          absent
            ? '{n} marked absent, {b} not found'
            : '{n} marked present, {b} not found',
          { n: doneCount, b: missingCount }
        )
      );
    } else {
      showToast(
        t(lang, absent ? '{n} marked absent' : '{n} marked present', {
          n: doneCount,
        })
      );
    }

    setRawIds('');
    startTransition(() => router.refresh());
  };

  const handleGridToggle = async (studentId: number, name: string) => {
    const meals: Meal[] =
      gridMeal === 'both' ? ['lunch', 'dinner'] : [gridMeal];
    const currentlyAbsent = meals.every((m) =>
      m === 'lunch' ? lunchSet.has(studentId) : dinnerSet.has(studentId)
    );
    const nextAbsent = !currentlyAbsent;

    const res = await adminMarkAction({
      rawIds: String(studentId),
      date,
      meals,
      absent: nextAbsent,
    });
    if (!res.ok) return;

    showToast(
      t(lang, nextAbsent ? '{n}: absent' : '{n}: present', { n: name })
    );
    startTransition(() => router.refresh());
  };

  const previewNames = activePreview.parsed
    .slice(0, 6)
    .map((s) => `${s.id} ${s.name}`)
    .join(', ');

  return (
    <AdminShell lang={lang}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="wide-h1">{t(lang, 'Mark by user ID')}</h1>
        <input
          type="date"
          aria-label={t(lang, 'Date')}
          value={date}
          onChange={(e) => {
            if (e.target.value) router.push(`/admin/mark?d=${e.target.value}`);
          }}
          className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px] w-auto"
        />
      </div>

      <div className="grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px] items-start">
        <Card className="grid gap-3.5">
          <h2>{t(lang, 'Type the IDs')}</h2>
          <label className="grid gap-1 font-medium">
            {t(lang, 'User IDs')}
            <textarea
              rows={3}
              value={rawIds}
              onChange={(e) => setRawIds(e.target.value)}
              placeholder={t(lang, '13, 1, 2, 3 or 20-25')}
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

          {activePreview.parsed.length > 0 && (
            <p className="text-[14px] text-[var(--ink)]">
              {activePreview.parsed.length > 6
                ? t(lang, '{n} selected: {l} and more', {
                    n: activePreview.parsed.length,
                    l: previewNames,
                  })
                : t(lang, '{n} selected: {l}', {
                    n: activePreview.parsed.length,
                    l: previewNames,
                  })}
            </p>
          )}

          {(activePreview.missing.length > 0 || activePreview.bad.length > 0) && (
            <p className="text-[14px] text-[var(--red)]">
              {t(lang, 'Not found: {l}', {
                l: [...activePreview.missing, ...activePreview.bad].join(', '),
              })}
            </p>
          )}

          <div className="flex gap-2.5 flex-wrap">
            <Button
              variant="primary"
              className="flex-1"
              disabled={isPending}
              onClick={() => handleBulkSubmit(true)}
            >
              {t(lang, 'Mark absent')}
            </Button>
            <Button
              className="flex-1"
              disabled={isPending}
              onClick={() => handleBulkSubmit(false)}
            >
              {t(lang, 'Mark present')}
            </Button>
          </div>

          <p className="text-[var(--soft)] text-[14px]">
            {t(
              lang,
              'Admin can correct attendance even after the deadline.'
            )}
          </p>
        </Card>

        <Card className="grid gap-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2>{t(lang, 'Or tap the numbers')}</h2>
            <div className="w-full sm:w-[240px]">
              <Segmented
                ariaLabel={t(lang, 'Meal')}
                value={gridMeal}
                onChange={setGridMeal}
                options={[
                  { value: 'lunch', label: t(lang, 'Lunch') },
                  { value: 'dinner', label: t(lang, 'Dinner') },
                  { value: 'both', label: t(lang, 'Both') },
                ]}
              />
            </div>
          </div>

          <p className="text-[var(--soft)] text-[14px]">
            {gridMeal === 'both'
              ? t(lang, 'Red is absent for both meals, {d}.', {
                  d: formatShortDate(date, lang),
                })
              : t(lang, 'Red is absent for {x}, {d}.', {
                  x: t(lang, gridMeal === 'lunch' ? 'lunch' : 'dinner'),
                  d: formatShortDate(date, lang),
                })}
          </p>

          <div className="num-grid">
            {students.map((s) => {
              const isAbs =
                gridMeal === 'lunch'
                  ? lunchSet.has(s.id)
                  : gridMeal === 'dinner'
                  ? dinnerSet.has(s.id)
                  : lunchSet.has(s.id) && dinnerSet.has(s.id);

              return (
                <Button
                  key={s.id}
                  variant={isAbs ? 'warn' : 'default'}
                  disabled={isPending}
                  onClick={() => handleGridToggle(s.id, s.name)}
                  title={`${s.id} ${s.name}`}
                  className="px-1 py-1 text-[17px]"
                >
                  {s.id}
                </Button>
              );
            })}
          </div>
        </Card>
      </div>
    </AdminShell>
  );
}
