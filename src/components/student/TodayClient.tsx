'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { StudentShell } from './StudentShell';
import { Toran } from '@/components/art/Toran';
import { Pot } from '@/components/art/Pot';
import { Kitchen } from '@/components/art/Kitchen';
import { Thali } from '@/components/art/Thali';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  addDays,
  formatIstClock,
  formatLongDate,
  formatShortDate,
  formatTime12,
  istNowParts,
} from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';
import type { TodayPageData } from '@/server/attendance';
import type { Meal } from '@/server/types';
import { toggleMealAction } from '@/app/(student)/actions';

export function TodayClient({
  lang,
  firstName,
  initialData,
  feeReminder,
}: {
  lang: Lang;
  firstName: string;
  initialData: TodayPageData;
  feeReminder?: { pending: number; dueDate: string; overdue: boolean } | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [feeDismissed, setFeeDismissed] = useState(false);

  const [serverNowMs, setServerNowMs] = useState<number>(() =>
    Date.parse(initialData.serverNowIso)
  );
  const [override, setOverride] = useState<{
    base: typeof initialData.absences;
    list: typeof initialData.absences;
  } | null>(null);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(new Set());

  const absences =
    override?.base === initialData.absences ? override.list : initialData.absences;

  useEffect(() => {
    const serverMs = Date.parse(initialData.serverNowIso);
    const offset = serverMs - Date.now();

    const interval = setInterval(() => {
      setServerNowMs(Date.now() + offset);
    }, 10000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setServerNowMs(Date.now() + offset);
        router.refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [initialData.serverNowIso, router]);

  const serverNow = useMemo(() => new Date(serverNowMs), [serverNowMs]);

  const closureSet = useMemo(
    () => new Set(initialData.closures),
    [initialData.closures]
  );

  const isMealOpenClient = (date: string, meal: Meal): boolean => {
    const parts = istNowParts(serverNow);
    if (date > parts.date) return true;
    if (date < parts.date) return false;
    const deadline =
      meal === 'lunch' ? initialData.lunchDeadline : initialData.dinnerDeadline;
    const [dh, dm] = deadline.split(':').map(Number);
    return parts.hours * 3600 + parts.minutes * 60 + parts.seconds < dh * 3600 + dm * 60;
  };

  // Refresh when a deadline passes
  useEffect(() => {
    const lunchOpenNow = isMealOpenClient(initialData.today, 'lunch');
    const dinnerOpenNow = isMealOpenClient(initialData.today, 'dinner');
    const wasLunchOpen = initialData.openMeals.includes(`${initialData.today}|lunch`);
    const wasDinnerOpen = initialData.openMeals.includes(`${initialData.today}|dinner`);
    if ((wasLunchOpen && !lunchOpenNow) || (wasDinnerOpen && !dinnerOpenNow)) {
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverNowMs]);

  const countdownLabel = (meal: Meal): string => {
    const parts = istNowParts(serverNow);
    const deadline =
      meal === 'lunch' ? initialData.lunchDeadline : initialData.dinnerDeadline;
    const [dh, dm] = deadline.split(':').map(Number);
    const remSec = dh * 3600 + dm * 60 - (parts.hours * 3600 + parts.minutes * 60 + parts.seconds);
    const mins = Math.max(1, Math.ceil(remSec / 60));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const span =
      h > 0 ? t(lang, '{h} h {m} min', { h, m }) : t(lang, '{m} min', { m });
    return t(lang, 'Closes in {t}', { t: span });
  };

  const getAbsence = (date: string, meal: Meal) =>
    absences.find((a) => a.date === date && a.meal === meal);

  const handleToggle = async (date: string, meal: Meal) => {
    const key = `${date}|${meal}`;
    if (pendingKeys.has(key)) return;

    const current = getAbsence(date, meal);
    if (current) {
      showToast(t(lang, 'Once marked absent, only admin can change it.'));
      return;
    }

    const snapshot = absences;
    const nextList = [...absences, { date, meal, markedBy: 'student' as const }];

    setPendingKeys((prev) => new Set(prev).add(key));
    setOverride({ base: initialData.absences, list: nextList });

    try {
      const res = await toggleMealAction({ date, meal, absent: true });
      if (!res.ok) {
        setOverride({ base: initialData.absences, list: snapshot });
        const msg =
          res.code === 'ABSENCE_LOCKED'
            ? t(lang, 'Once marked absent, only admin can change it.')
            : res.code === 'DEADLINE_PASSED'
            ? t(lang, 'The deadline for this meal has passed.')
            : t(lang, 'Pick today or a later day.');
        showToast(msg);
        router.refresh();
        return;
      }

      const mealName = t(lang, meal === 'lunch' ? 'Lunch' : 'Dinner');
      const dateStr = formatShortDate(date, lang);
      showToast(t(lang, '{x}, {d}: marked absent', { x: mealName, d: dateStr }));
    } finally {
      setPendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const nextDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(initialData.today, i + 1)),
    [initialData.today]
  );

  const hero = (
    <>
      <Toran />
      <div className="max-w-[1200px] mx-auto px-4 pt-2.5 pb-[96px] flex justify-between items-center gap-3.5 relative">
        <div>
          <h1 className="wide-h1">{t(lang, 'Hi {n}', { n: firstName })}</h1>
          <p className="text-[16px] mt-1">{formatLongDate(initialData.today, lang)}</p>
          <span className="num text-[32px] font-bold tabular-nums block mt-0.5">
            {formatIstClock(serverNow)}
          </span>
        </div>
        <div className="shrink-0">
          <Pot className="w-[120px] min-[900px]:hidden block" />
          <Kitchen className="hidden min-[900px]:block w-[320px]" />
        </div>
      </div>
    </>
  );

  return (
    <StudentShell
      lang={lang}
      unreadNotices={initialData.unreadNotices}
      notices={initialData.notices}
      headerExtra={hero}
    >
      <div className="-mt-[78px] grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px]">
        {(['lunch', 'dinner'] as Meal[]).map((meal) => {
          const isLunch = meal === 'lunch';
          const mealTitle = t(lang, isLunch ? 'Lunch' : 'Dinner');
          const deadlineStr = isLunch
            ? initialData.lunchDeadline
            : initialData.dinnerDeadline;
          const closed = closureSet.has(`${initialData.today}|${meal}`);
          const open = !closed && isMealOpenClient(initialData.today, meal);
          const abs = getAbsence(initialData.today, meal);
          const absent = Boolean(abs);
          const menuText =
            initialData.menus[initialData.today]?.[meal] || '';

          return (
            <Card key={meal} className="meal-card">
              <div className="flex items-center justify-between gap-2.5 flex-wrap">
                <h2>{mealTitle}</h2>
                <span className="tag">
                  {closed
                    ? t(lang, 'Mess closed')
                    : !open
                    ? t(lang, 'Closed at {t}', { t: formatTime12(deadlineStr) })
                    : countdownLabel(meal)}
                </span>
              </div>

              <div className="grid grid-cols-[92px_minmax(0,1fr)] sm:grid-cols-1 gap-3 items-center">
                <Thali
                  meal={meal}
                  empty={absent || closed}
                  ariaLabel={t(lang, absent || closed ? 'Empty plate' : 'Full thali')}
                  className="w-[92px] sm:w-full sm:max-w-[210px] mx-auto block"
                />

                <div className="grid gap-2">
                  <div>
                    <p
                      className={`font-[family-name:var(--font-baloo)] font-bold text-[19px] sm:text-[21px] leading-[1.2] ${
                        absent && !closed ? 'text-[var(--red)]' : ''
                      }`}
                    >
                      {closed
                        ? t(lang, isLunch ? 'No lunch today' : 'No dinner today')
                        : absent
                        ? t(lang, 'You are marked absent')
                        : t(lang, 'You are counted present')}
                    </p>
                    {!closed && menuText && (
                      <p className="text-[var(--soft)] text-[14px] sm:text-[16px] mt-0.5">{menuText}</p>
                    )}
                    {abs?.markedBy === 'admin' && !closed && (
                      <p className="text-[var(--soft)] text-[13px] mt-0.5">
                        {t(lang, 'Marked by admin')}
                      </p>
                    )}
                  </div>

                  {!closed && (
                    <>
                      {!open ? (
                        <Button disabled className="w-full min-h-[46px] sm:min-h-[52px] text-[16px] sm:text-[18px]">
                          {t(lang, absent ? 'Absence locked' : 'Attendance locked')}
                        </Button>
                      ) : absent ? (
                        <Button disabled className="w-full min-h-[46px] sm:min-h-[52px] text-[16px] sm:text-[18px]">
                          {t(lang, 'Absence locked')}
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          onClick={() => handleToggle(initialData.today, meal)}
                          disabled={pendingKeys.has(`${initialData.today}|${meal}`)}
                          className="w-full min-h-[46px] sm:min-h-[52px] text-[16px] sm:text-[18px]"
                        >
                          {t(lang, 'Mark absent')}
                        </Button>
                      )}

                      {open && (
                        <p className="text-[var(--soft)] text-[13px] sm:text-[14px]">
                          {absent
                            ? t(lang, 'Once marked absent, only admin can change it.')
                            : t(lang, 'Change it any time before {t}.', {
                                t: formatTime12(deadlineStr),
                              })}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {feeReminder && !feeDismissed && (
        <div
          role="alert"
          className="fixed bottom-[78px] min-[900px]:bottom-6 right-4 left-4 sm:left-auto sm:max-w-[420px] z-40 rounded-[14px] border-2 border-[var(--red)] bg-[var(--card)] shadow-2xl p-3.5 flex items-center justify-between gap-3"
        >
          <p className="font-bold text-[15px] text-[var(--red)]">
            {t(
              lang,
              feeReminder.overdue
                ? 'Fee overdue: ₹{p} pending (was due {d}).'
                : 'Fee reminder: ₹{p} pending. Please pay by {d}.',
              {
                p: feeReminder.pending,
                d: formatShortDate(feeReminder.dueDate, lang),
              }
            )}
          </p>
          <button
            type="button"
            onClick={() => setFeeDismissed(true)}
            aria-label={t(lang, 'Dismiss')}
            className="min-h-[44px] min-w-[44px] rounded-[10px] font-bold text-[var(--red)] hover:bg-[var(--redbg)] cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      <Card>
        <div className="mb-3">
          <h2>{t(lang, 'Next 7 days')}</h2>
          <p className="text-[var(--soft)] text-[15px]">
            {t(lang, 'Once marked absent, only admin can change it.')}
          </p>
        </div>

        <div className="grid">
          <div className="grid grid-cols-[minmax(0,1fr)_82px_82px] min-[420px]:grid-cols-[minmax(0,1fr)_96px_96px] gap-2 pb-1.5 text-[13px] font-bold text-[var(--soft)] text-center">
            <span className="text-left">{t(lang, 'Date')}</span>
            <span>{t(lang, 'Lunch')}</span>
            <span>{t(lang, 'Dinner')}</span>
          </div>
          {nextDays.map((d, idx) => {
            const lunchClosed = closureSet.has(`${d}|lunch`);
            const dinnerClosed = closureSet.has(`${d}|dinner`);
            const lunchAbsent = Boolean(getAbsence(d, 'lunch'));
            const dinnerAbsent = Boolean(getAbsence(d, 'dinner'));

            return (
              <div
                key={d}
                className="grid grid-cols-[minmax(0,1fr)_82px_82px] min-[420px]:grid-cols-[minmax(0,1fr)_96px_96px] gap-2 items-center py-2 border-t border-[var(--line)]"
              >
                <span className="font-medium whitespace-nowrap truncate">
                  {idx === 0 ? t(lang, 'Tomorrow') : formatShortDate(d, lang)}
                </span>

                {(['lunch', 'dinner'] as Meal[]).map((m) => {
                  const isL = m === 'lunch';
                  const isClosed = isL ? lunchClosed : dinnerClosed;
                  const isAbsent = isL ? lunchAbsent : dinnerAbsent;
                  const label = t(lang, isL ? 'Lunch' : 'Dinner');
                  const key = `${d}|${m}`;

                  if (isClosed) {
                    return (
                      <Button key={m} disabled className="px-1.5 py-1.5 text-[14px]">
                        {t(lang, 'Closed')}
                      </Button>
                    );
                  }

                  return (
                    <Button
                      key={m}
                      variant={isAbsent ? 'warn' : 'default'}
                      disabled={isAbsent || pendingKeys.has(key)}
                      onClick={() => handleToggle(d, m)}
                      aria-label={t(
                        lang,
                        isAbsent ? '{x} {d}, absent' : '{x} {d}, present',
                        { x: label, d: formatShortDate(d, lang) }
                      )}
                      className="px-1.5 py-1.5 text-[14px]"
                    >
                      {isAbsent ? t(lang, 'Absent') : label}
                    </Button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </Card>
    </StudentShell>
  );
}
