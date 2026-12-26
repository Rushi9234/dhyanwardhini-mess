'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  adminLoginSchema,
  changePinSchema,
  setMyAbsenceSchema,
} from '@/lib/schemas';
import { markNoticesRead, setMyAbsence } from '@/server/attendance';
import { changeStudentPin, loginAdmin, logoutStudent, verifyAdmin2faCode } from '@/server/auth';
import { requireStudentApi } from '@/server/session';
import type { Meal } from '@/server/types';

export async function toggleMealAction(input: {
  date: string;
  meal: Meal;
  absent: boolean;
}): Promise<{ ok: true; changed: number } | { ok: false; code: string }> {
  const student = await requireStudentApi();
  const parsed = setMyAbsenceSchema.safeParse({
    from: input.date,
    to: input.date,
    meals: [input.meal],
    absent: input.absent,
  });
  if (!parsed.success) {
    return { ok: false, code: 'BAD_RANGE' };
  }

  const res = await setMyAbsence(
    student.id,
    parsed.data.from,
    parsed.data.to,
    parsed.data.meals,
    parsed.data.absent
  );
  if (!res.ok) {
    return { ok: false, code: res.code };
  }
  revalidatePath('/');
  revalidatePath('/leave');
  revalidatePath('/month');
  return { ok: true, changed: res.changed };
}

export async function applyLeaveAction(input: {
  from: string;
  to: string;
  meals: Meal[];
}): Promise<{ ok: true; changed: number } | { ok: false; code: string }> {
  const student = await requireStudentApi();
  const parsed = setMyAbsenceSchema.safeParse({
    from: input.from,
    to: input.to,
    meals: input.meals,
    absent: true,
  });
  if (!parsed.success) {
    return { ok: false, code: 'BAD_RANGE' };
  }

  const res = await setMyAbsence(
    student.id,
    parsed.data.from,
    parsed.data.to,
    parsed.data.meals,
    true
  );
  if (!res.ok) {
    return { ok: false, code: res.code };
  }
  revalidatePath('/');
  revalidatePath('/leave');
  revalidatePath('/month');
  return { ok: true, changed: res.changed };
}

export async function markNoticesReadAction(): Promise<void> {
  const student = await requireStudentApi();
  await markNoticesRead(student.id);
  revalidatePath('/');
}

export async function logoutAction(): Promise<void> {
  await logoutStudent();
  redirect('/login');
}

export async function adminLoginAction(
  _prev: { error?: string; needs2fa?: boolean },
  formData: FormData
): Promise<{ error?: string; needs2fa?: boolean }> {
  const student = await requireStudentApi();
  const parsed = adminLoginSchema.safeParse({
    password: formData.get('password'),
  });
  if (!parsed.success) {
    return { error: 'Wrong password.' };
  }

  const res = await loginAdmin(student.id, parsed.data.password);
  if (!res.ok) {
    if (res.reason === 'NEEDS_2FA') {
      return { needs2fa: true };
    }
    if (res.reason === 'NOT_ADMIN') {
      return { error: 'You do not have admin access.' };
    }
    if (res.reason === 'LOCKED') {
      return { error: 'Too many failed attempts. Try again in 15 minutes.' };
    }
    return { error: 'Wrong password.' };
  }
  redirect('/admin');
}

export async function verifyAdmin2faAction(
  _prev: { error?: string },
  formData: FormData
): Promise<{ error?: string }> {
  const student = await requireStudentApi();
  const code = String(formData.get('code') ?? '');
  const ok = await verifyAdmin2faCode(student.id, code);
  if (!ok) {
    return { error: 'Invalid or expired code.' };
  }
  redirect('/admin');
}

export async function changeOwnPinAction(input: {
  currentPin: string;
  newPin: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const student = await requireStudentApi();
  const parsed = changePinSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'PIN must be 6 digits.' };
  }
  const res = await changeStudentPin(
    student,
    parsed.data.newPin,
    parsed.data.currentPin
  );
  if (!res.ok) {
    return { ok: false, error: 'Wrong current PIN.' };
  }
  return { ok: true };
}
