'use server';

import { redirect } from 'next/navigation';
import { changePinSchema, loginSchema, pinSchema } from '@/lib/schemas';
import {
  changeStudentPin,
  initializeDemoModeCredentials,
  loginStudent,
} from '@/server/auth';
import { requireStudent } from '@/server/session';
import { z } from 'zod';

export type LoginActionState = {
  error?: string;
  needsInit?: boolean;
};

export async function loginAction(
  _prev: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    id: formData.get('id'),
    pin: formData.get('pin'),
  });

  if (!parsed.success) {
    return { error: 'That ID and PIN do not match.' };
  }

  const res = await loginStudent(parsed.data.id, parsed.data.pin);
  if (!res.ok) {
    if (res.reason === 'NOT_INITIALIZED') {
      return { needsInit: true };
    }
    if (res.reason === 'LOCKED') {
      return { error: 'Too many failed attempts. Try again in 15 minutes.' };
    }
    return { error: 'That ID and PIN do not match.' };
  }

  if (res.mustChangePin) {
    redirect('/change-pin');
  }
  redirect('/');
}

const demoInitSchema = z.object({
  studentPin: pinSchema,
  adminPassword: z.string().min(6).max(100),
});

export async function initDemoAction(
  _prev: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const parsed = demoInitSchema.safeParse({
    studentPin: formData.get('studentPin'),
    adminPassword: formData.get('adminPassword'),
  });
  if (!parsed.success) {
    return { error: 'Use at least 6 characters.', needsInit: true };
  }

  await initializeDemoModeCredentials(
    parsed.data.studentPin,
    parsed.data.adminPassword
  );
  redirect('/login');
}

export type ChangePinState = {
  error?: string;
};

export async function changePinAction(
  _prev: ChangePinState,
  formData: FormData
): Promise<ChangePinState> {
  const student = await requireStudent({ allowMustChangePin: true });

  const newPin = String(formData.get('newPin') ?? '');
  const confirmPin = String(formData.get('confirmPin') ?? '');
  if (newPin !== confirmPin) {
    return { error: 'PINs do not match.' };
  }

  const currentPin = student.must_change_pin
    ? undefined
    : String(formData.get('currentPin') ?? '');

  const parsed = changePinSchema.safeParse({ currentPin, newPin });
  if (!parsed.success) {
    return { error: 'PIN must be 6 digits.' };
  }

  const res = await changeStudentPin(
    student,
    parsed.data.newPin,
    parsed.data.currentPin
  );
  if (!res.ok) {
    return { error: 'Wrong current PIN.' };
  }

  redirect('/');
}
