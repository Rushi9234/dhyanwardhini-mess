'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { StudentShell } from './StudentShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { t, type Lang } from '@/lib/i18n';
import {
  adminLoginAction,
  changeOwnPinAction,
  logoutAction,
  verifyAdmin2faAction,
} from '@/app/(student)/actions';

export function SettingsClient({
  lang,
  studentId,
  name,
  room,
  isAdmin,
  feesPaid,
  feesPending,
}: {
  lang: Lang;
  studentId: number;
  name: string;
  room: string;
  isAdmin: boolean;
  feesPaid: number;
  feesPending: number;
}) {
  const { showToast } = useToast();
  const [adminState, adminAction, isAdminPending] = useActionState(
    adminLoginAction,
    {}
  );
  const [twoFaState, twoFaAction, isTwoFaPending] = useActionState(
    verifyAdmin2faAction,
    {}
  );

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    if (newPin !== confirmPin) {
      setPinError(t(lang, 'PINs do not match.'));
      return;
    }
    setPinBusy(true);
    try {
      const res = await changeOwnPinAction({ currentPin, newPin });
      if (!res.ok) {
        setPinError(t(lang, res.error));
        return;
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      showToast(t(lang, 'PIN changed'));
    } finally {
      setPinBusy(false);
    }
  };

  return (
    <StudentShell lang={lang}>
      <div className="pt-5 grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px] items-start">
        <div className="grid gap-[18px]">
          <Card>
            <h2>{name}</h2>
            <p className="text-[var(--soft)] mt-1">
              {t(lang, 'User ID {n}, room {r}', { n: studentId, r: room || '—' })}
            </p>
            <p
              className={`text-[15px] font-medium mt-1 mb-3.5 ${
                feesPending > 0 ? 'text-[var(--red)]' : 'text-[var(--soft)]'
              }`}
            >
              {t(lang, 'Fee status: ₹{a} paid, ₹{p} pending', {
                a: feesPaid,
                p: feesPending,
              })}
            </p>
            <div className="flex items-center gap-2.5 flex-wrap">
              <Link
                href="/receipt"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-[10px] font-bold text-[16px] bg-[var(--steel)] text-[var(--ink)] no-underline"
              >
                {t(lang, 'Fee Receipt')}
              </Link>
              <form action={logoutAction}>
                <Button type="submit">{t(lang, 'Log out')}</Button>
              </form>
            </div>
          </Card>

          <Card>
            <form onSubmit={handlePinSubmit} className="grid gap-3">
              <h2>{t(lang, 'Change PIN')}</h2>
              <label className="grid gap-1 font-medium">
                {t(lang, 'Current PIN')}
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                />
              </label>
              <label className="grid gap-1 font-medium">
                {t(lang, 'New 6-digit PIN')}
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                />
              </label>
              <label className="grid gap-1 font-medium">
                {t(lang, 'Confirm PIN')}
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                />
              </label>
              {pinError && (
                <p className="text-[var(--red)] font-medium" role="alert">
                  {pinError}
                </p>
              )}
              <Button type="submit" variant="primary" disabled={pinBusy}>
                {t(lang, 'Save PIN')}
              </Button>
            </form>
          </Card>
        </div>

        {isAdmin && (
          <Card>
            {adminState.needs2fa ? (
              <form action={twoFaAction} className="grid gap-3.5">
                <h2>{t(lang, 'Admin login')}</h2>
                <label className="grid gap-1 font-medium">
                  {t(lang, 'Enter 6-digit verification code')}
                  <input
                    name="code"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    autoComplete="off"
                    className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                  />
                </label>
                {twoFaState.error && (
                  <p className="text-[var(--red)] font-medium" role="alert">
                    {t(lang, twoFaState.error)}
                  </p>
                )}
                <Button type="submit" variant="primary" disabled={isTwoFaPending}>
                  {t(lang, 'Verify')}
                </Button>
              </form>
            ) : (
              <form action={adminAction} className="grid gap-3.5">
                <h2>{t(lang, 'Admin login')}</h2>
                <label className="grid gap-1 font-medium">
                  {t(lang, 'Admin password')}
                  <input
                    name="password"
                    type="password"
                    required
                    autoComplete="off"
                    className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                  />
                </label>
                {adminState.error && (
                  <p className="text-[var(--red)] font-medium" role="alert">
                    {t(lang, adminState.error)}
                  </p>
                )}
                <Button type="submit" variant="primary" disabled={isAdminPending}>
                  {t(lang, 'Open admin dashboard')}
                </Button>
              </form>
            )}
          </Card>
        )}
      </div>
    </StudentShell>
  );
}
