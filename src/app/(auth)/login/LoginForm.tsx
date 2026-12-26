'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { t, type Lang } from '@/lib/i18n';
import { initDemoAction, loginAction, type LoginActionState } from '../actions';

export function LoginForm({
  lang,
  isDemo,
  demoInitialized,
}: {
  lang: Lang;
  isDemo: boolean;
  demoInitialized: boolean;
}) {
  const [state, formAction, isPending] = useActionState<LoginActionState, FormData>(
    loginAction,
    {}
  );
  const [initState, initAction, isInitPending] = useActionState<LoginActionState, FormData>(
    initDemoAction,
    {}
  );

  if (isDemo && (!demoInitialized || state.needsInit)) {
    return (
      <Card>
        <form action={initAction} className="grid gap-3.5">
          <h1>{t(lang, 'Student login')}</h1>
          <p className="text-[var(--soft)]">
            {t(lang, 'Demo mode (no Supabase keys set yet)')}
          </p>
          <label className="grid gap-1 font-medium">
            {t(lang, 'New 6-digit PIN')}
            <input
              name="studentPin"
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              autoComplete="off"
              className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
            />
          </label>
          <label className="grid gap-1 font-medium">
            {t(lang, 'Admin password')}
            <input
              name="adminPassword"
              type="password"
              minLength={6}
              required
              autoComplete="off"
              className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
            />
          </label>
          {initState.error && (
            <p className="text-[var(--red)] font-medium" role="alert">
              {t(lang, initState.error)}
            </p>
          )}
          <Button type="submit" variant="primary" disabled={isInitPending}>
            {t(lang, 'Save')}
          </Button>
        </form>
      </Card>
    );
  }

  return (
    <Card>
      <form action={formAction} className="grid gap-3.5">
        <h1>{t(lang, 'Student login')}</h1>
        <p className="text-[var(--soft)]">
          {t(lang, 'You stay logged in on this device after the first time.')}
        </p>

        <label className="grid gap-1 font-medium">
          {t(lang, 'User ID')}
          <input
            name="id"
            type="text"
            inputMode="numeric"
            required
            autoComplete="off"
            className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
          />
        </label>

        <label className="grid gap-1 font-medium">
          {t(lang, 'PIN')}
          <input
            name="pin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            required
            autoComplete="off"
            className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
          />
        </label>

        {state.error && (
          <p className="text-[var(--red)] font-medium" role="alert">
            {t(lang, state.error)}
          </p>
        )}

        <Button type="submit" variant="primary" disabled={isPending}>
          {t(lang, 'Log in')}
        </Button>

        {isDemo && (
          <p className="text-[var(--soft)] text-[14px]">
            {t(lang, 'Demo mode (no Supabase keys set yet)')} · ID <code>0</code> / PIN <code>123456</code>
          </p>
        )}
      </form>
    </Card>
  );
}
