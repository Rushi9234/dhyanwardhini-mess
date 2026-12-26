'use client';

import { useState, type ReactNode } from 'react';
import { TopBar, BottomNav } from '@/components/ui/NavShell';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { formatShortDate, formatDate } from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';
import type { NoticeRow } from '@/server/types';
import { markNoticesReadAction } from '@/app/(student)/actions';

export function StudentShell({
  lang,
  unreadNotices = 0,
  notices = [],
  headerExtra,
  children,
}: {
  lang: Lang;
  unreadNotices?: number;
  notices?: NoticeRow[];
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(unreadNotices);

  const handleOpenNotices = async () => {
    setOpen(true);
    if (unread > 0) {
      setUnread(0);
      await markNoticesReadAction();
    }
  };

  const renderNoticeText = (n: NoticeRow) => {
    if (n.kind === 'menu') {
      const dateStr = n.payload.date
        ? formatShortDate(n.payload.date, lang)
        : '';
      return t(lang, 'Menu for {d}. Lunch: {l}. Dinner: {n}', {
        d: dateStr,
        l: n.payload.lunch ?? '',
        n: n.payload.dinner ?? '',
      });
    }
    const mealLabel = t(lang, n.payload.meal === 'dinner' ? 'dinner' : 'lunch');
    const dateStr = n.payload.date ? formatShortDate(n.payload.date, lang) : '';
    return t(lang, 'Mess closed for {x} on {d}.', {
      x: mealLabel,
      d: dateStr,
    });
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <TopBar
        lang={lang}
        mode="student"
        unreadNotices={unread}
        onOpenNotices={handleOpenNotices}
      >
        {headerExtra}
      </TopBar>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 pb-8 grid gap-[18px] min-[900px]:gap-6 content-start">
        {children}
      </main>

      <BottomNav lang={lang} mode="student" />

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t(lang, 'Notices')}
      >
        <div className="grid gap-3">
          {notices.length === 0 ? (
            <p className="text-[var(--soft)]">{t(lang, 'No notices yet.')}</p>
          ) : (
            <div className="max-h-[55vh] overflow-y-auto divide-y divide-[var(--line)]">
              {notices.map((n) => (
                <div key={n.id} className="py-2.5">
                  <p className="text-[15px]">{renderNoticeText(n)}</p>
                  <p className="text-[13px] text-[var(--soft)] mt-0.5">
                    {formatDate(n.created_at.slice(0, 10), lang, {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end pt-1">
            <Button onClick={() => setOpen(false)}>{t(lang, 'Close')}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
