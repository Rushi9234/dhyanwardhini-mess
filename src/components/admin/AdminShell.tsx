'use client';

import type { ReactNode } from 'react';
import { TopBar, BottomNav } from '@/components/ui/NavShell';
import type { Lang } from '@/lib/i18n';
import { leaveAdminAction } from '@/app/admin/actions';

export function AdminShell({
  lang,
  children,
}: {
  lang: Lang;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <TopBar
        lang={lang}
        mode="admin"
        onLeaveAdmin={() => {
          void leaveAdminAction();
        }}
      />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 py-5 pb-8 grid gap-[18px] min-[900px]:gap-6 content-start">
        {children}
      </main>

      <BottomNav lang={lang} mode="admin" />
    </div>
  );
}
