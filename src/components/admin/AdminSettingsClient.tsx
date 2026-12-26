'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell } from './AdminShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { t, type Lang } from '@/lib/i18n';
import {
  changeAdminPasswordAction,
  updateDeadlinesAction,
} from '@/app/admin/actions';

export function AdminSettingsClient({
  lang,
  initialLunchDeadline,
  initialDinnerDeadline,
}: {
  lang: Lang;
  initialLunchDeadline: string;
  initialDinnerDeadline: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [lunchDeadline, setLunchDeadline] = useState(initialLunchDeadline);
  const [dinnerDeadline, setDinnerDeadline] = useState(initialDinnerDeadline);
  const [newPassword, setNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  const handleSaveDeadlines = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateDeadlinesAction({ lunchDeadline, dinnerDeadline });
    if (!res.ok) {
      showToast(t(lang, 'Invalid input'));
      return;
    }
    showToast(t(lang, 'Deadlines saved'));
    startTransition(() => router.refresh());
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPassword.length < 6) {
      setPwError(t(lang, 'Use at least 6 characters.'));
      return;
    }
    const res = await changeAdminPasswordAction(newPassword);
    if (!res.ok) {
      setPwError(t(lang, res.error));
      return;
    }
    setNewPassword('');
    showToast(t(lang, 'Password changed'));
    startTransition(() => router.refresh());
  };

  return (
    <AdminShell lang={lang}>
      <h1 className="wide-h1">{t(lang, 'Admin settings')}</h1>

      <div className="grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px] items-start">
        <Card>
          <form onSubmit={handleSaveDeadlines} className="grid gap-3">
            <h2>{t(lang, 'Deadlines')}</h2>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Lunch')}
              <input
                type="time"
                value={lunchDeadline}
                onChange={(e) => setLunchDeadline(e.target.value)}
                required
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Dinner')}
              <input
                type="time"
                value={dinnerDeadline}
                onChange={(e) => setDinnerDeadline(e.target.value)}
                required
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t(lang, 'Save deadlines')}
            </Button>
          </form>
        </Card>

        <Card>
          <form onSubmit={handleChangePassword} className="grid gap-3">
            <h2>{t(lang, 'Change password')}</h2>
            <label className="grid gap-1 font-medium">
              {t(lang, 'New password')}
              <input
                type="password"
                minLength={6}
                required
                autoComplete="off"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            {pwError && (
              <p className="text-[var(--red)] font-medium" role="alert">
                {pwError}
              </p>
            )}
            <Button type="submit" variant="primary" disabled={isPending}>
              {t(lang, 'Change password')}
            </Button>
          </form>
        </Card>
      </div>
    </AdminShell>
  );
}
