'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { t, type Lang } from '@/lib/i18n';
import { changePinAction, type ChangePinState } from '../actions';

export function ChangePinForm({
  lang,
  mustChangePin,
}: {
  lang: Lang;
  mustChangePin: boolean;
}) {
  const [state, formAction, isPending] = useActionState<ChangePinState, FormData>(
    changePinAction,
    {}
  );

  return (
    <Card className="max-w-[440px] w-full mx-auto">
      <form action={formAction} className="grid gap-3.5">
        <h1>{t(lang, 'Change PIN')}</h1>
        {mustChangePin && (
          <p className="text-[var(--soft)]">
            {t(lang, 'Choose a new 6-digit PIN before continuing.')}
          </p>
        )}

        {!mustChangePin && (
          <label className="grid gap-1 font-medium">
            {t(lang, 'Current PIN')}
            <input
              name="currentPin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              autoComplete="off"
              className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
            />
          </label>
        )}

        <label className="grid gap-1 font-medium">
          {t(lang, 'New 6-digit PIN')}
          <input
            name="newPin"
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
          {t(lang, 'Confirm PIN')}
          <input
            name="confirmPin"
            type="password"
            inputMode="numeric"
            pattern="\d{6}"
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
          {t(lang, 'Save PIN')}
        </Button>
      </form>
    </Card>
  );
}
