'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  adminMarkSchema,
  adminPasswordSchema,
  closureToggleSchema,
  deadlinesSchema,
  guestMealSchema,
  memberCreateSchema,
  memberUpdateSchema,
  menuSaveSchema,
  ymdSchema,
} from '@/lib/schemas';
import { leaveAdmin } from '@/server/auth';
import {
  addGuestMeal,
  generateGuestMealsCsv,
  removeGuestMeal,
} from '@/server/guest-meals';
import {
  createMember,
  deleteMember,
  getStudentHistoryForAdmin,
  importMembersCsv,
  markMemberPaid,
  resetMemberPin,
  toggleMemberAdmin,
  undoDeleteMember,
  updateMember,
} from '@/server/members';
import {
  changeAdminPassword,
  saveMenu,
  toggleClosure,
  updateDeadlines,
} from '@/server/menu';
import {
  adminMarkAbsences,
  generateDayCsv,
  generateLocalBackupJson,
  generateMembersFeesCsv,
  generateMonthlyCsv,
  previewMarkIds,
} from '@/server/reports';
import { askAdminAi } from '@/server/ai';
import { requireAdminApi } from '@/server/session';
import type { Meal } from '@/server/types';
import type { Lang } from '@/lib/i18n';
import { z } from 'zod';

export async function leaveAdminAction(): Promise<void> {
  await leaveAdmin();
  redirect('/');
}

export async function previewMarkIdsAction(rawIds: string) {
  await requireAdminApi();
  return previewMarkIds(rawIds);
}

export async function adminMarkAction(input: {
  rawIds: string;
  date: string;
  meals: Meal[];
  absent: boolean;
}) {
  await requireAdminApi();
  const parsed = adminMarkSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid input' };
  }
  const res = await adminMarkAbsences(
    parsed.data.rawIds,
    parsed.data.date,
    parsed.data.meals,
    parsed.data.absent
  );
  revalidatePath('/admin');
  revalidatePath('/admin/mark');
  return { ok: true as const, ...res };
}

export async function createMemberAction(input: {
  name: string;
  room: string;
  monthlyFee?: number;
  feesPaid?: number;
  feeDueDate?: string;
  phone?: string;
  email?: string;
  lastRenewalDate?: string;
  isAdmin?: boolean;
}) {
  await requireAdminApi();
  const parsed = memberCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: 'Enter the name.' };
  }
  const res = await createMember(parsed.data.name, parsed.data.room, {
    monthlyFee: parsed.data.monthlyFee,
    feesPaid: parsed.data.feesPaid,
    feeDueDate: parsed.data.feeDueDate || null,
    phone: parsed.data.phone,
    email: parsed.data.email,
    lastRenewalDate: parsed.data.lastRenewalDate || null,
    isAdmin: parsed.data.isAdmin,
  });
  revalidatePath('/admin/members');
  revalidatePath('/admin');
  return { ok: true as const, ...res };
}

export async function updateMemberAction(input: {
  id: number;
  name: string;
  room: string;
  monthlyFee?: number;
  feesPaid?: number;
  feeDueDate?: string;
  phone?: string;
  email?: string;
  lastRenewalDate?: string;
  isAdmin?: boolean;
}) {
  await requireAdminApi();
  const parsed = memberUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: 'Enter the name.' };
  }
  await updateMember(parsed.data.id, parsed.data.name, parsed.data.room, {
    monthlyFee: parsed.data.monthlyFee,
    feesPaid: parsed.data.feesPaid,
    feeDueDate: parsed.data.feeDueDate || null,
    phone: parsed.data.phone,
    email: parsed.data.email,
    lastRenewalDate: parsed.data.lastRenewalDate || null,
    isAdmin: parsed.data.isAdmin,
  });
  revalidatePath('/admin/members');
  revalidatePath('/admin');
  revalidatePath('/');
  revalidatePath('/settings');
  return { ok: true as const };
}

export async function getStudentHistoryAction(studentId: number) {
  await requireAdminApi();
  return getStudentHistoryForAdmin(studentId, 14);
}

export async function toggleMemberAdminAction(id: number, isAdmin: boolean) {
  await requireAdminApi();
  await toggleMemberAdmin(id, isAdmin);
  revalidatePath('/admin/members');
  revalidatePath('/settings');
  return { ok: true as const };
}

export async function markMemberPaidAction(id: number) {
  await requireAdminApi();
  await markMemberPaid(id);
  revalidatePath('/admin/members');
  revalidatePath('/admin');
  revalidatePath('/');
  revalidatePath('/settings');
  return { ok: true as const };
}

export async function resetMemberPinAction(id: number) {
  await requireAdminApi();
  const res = await resetMemberPin(id);
  revalidatePath('/admin/members');
  return { ok: true as const, ...res };
}

export async function deleteMemberAction(id: number) {
  await requireAdminApi();
  const res = await deleteMember(id);
  revalidatePath('/admin/members');
  revalidatePath('/admin');
  return { ok: true as const, ...res };
}

export async function undoDeleteMemberAction(id: number) {
  await requireAdminApi();
  await undoDeleteMember(id);
  revalidatePath('/admin/members');
  revalidatePath('/admin');
  return { ok: true as const };
}

export async function importMembersCsvAction(
  rows: { name: string; room: string }[]
) {
  await requireAdminApi();
  const valid: { name: string; room: string }[] = [];
  for (const r of rows.slice(0, 1000)) {
    const parsed = memberCreateSchema.safeParse(r);
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }
  if (valid.length === 0) {
    return { ok: false as const, error: 'Enter the name.' };
  }
  const created = await importMembersCsv(valid);
  revalidatePath('/admin/members');
  revalidatePath('/admin');
  return { ok: true as const, created };
}

export async function saveMenuAction(input: {
  date: string;
  lunch: string;
  dinner: string;
  notify: boolean;
}) {
  await requireAdminApi();
  const parsed = menuSaveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid input' };
  }
  await saveMenu(
    parsed.data.date,
    parsed.data.lunch,
    parsed.data.dinner,
    parsed.data.notify
  );
  revalidatePath('/admin/menu');
  revalidatePath('/');
  return { ok: true as const };
}

export async function toggleClosureAction(input: {
  date: string;
  meal: Meal;
  closed: boolean;
}) {
  await requireAdminApi();
  const parsed = closureToggleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid input' };
  }
  await toggleClosure(parsed.data.date, parsed.data.meal, parsed.data.closed);
  revalidatePath('/admin/menu');
  revalidatePath('/admin');
  revalidatePath('/');
  return { ok: true as const };
}

export async function updateDeadlinesAction(input: {
  lunchDeadline: string;
  dinnerDeadline: string;
}) {
  await requireAdminApi();
  const parsed = deadlinesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid deadlines' };
  }
  await updateDeadlines(parsed.data.lunchDeadline, parsed.data.dinnerDeadline);
  revalidatePath('/admin/settings');
  revalidatePath('/');
  return { ok: true as const };
}

export async function changeAdminPasswordAction(newPassword: string) {
  const { student } = await requireAdminApi();
  const parsed = adminPasswordSchema.safeParse({ newPassword });
  if (!parsed.success) {
    return { ok: false as const, error: 'Use at least 6 characters.' };
  }
  await changeAdminPassword(student.id, parsed.data.newPassword);
  revalidatePath('/admin/settings');
  return { ok: true as const };
}

export async function downloadDayCsvAction(date: string) {
  await requireAdminApi();
  const parsed = ymdSchema.safeParse(date);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid date' };
  }
  const csv = await generateDayCsv(parsed.data);
  return { ok: true as const, csv };
}

export async function downloadMonthlyCsvAction(yearMonth: string) {
  await requireAdminApi();
  const parsed = z.string().regex(/^\d{4}-\d{2}$/).safeParse(yearMonth);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid month' };
  }
  const csv = await generateMonthlyCsv(parsed.data);
  return { ok: true as const, csv };
}

export async function downloadMembersFeesCsvAction() {
  await requireAdminApi();
  const csv = await generateMembersFeesCsv();
  return { ok: true as const, csv };
}

export async function downloadLocalBackupAction() {
  await requireAdminApi();
  const json = await generateLocalBackupJson();
  return { ok: true as const, json };
}

export async function askAdminAiAction(question: string, lang: Lang) {
  await requireAdminApi();
  const answer = await askAdminAi(question, lang);
  return { ok: true as const, answer };
}

export async function addGuestMealAction(input: {
  studentId: number;
  guestName: string;
  date: string;
  meal: Meal;
  count: number;
  rate: number;
}) {
  await requireAdminApi();
  const parsed = guestMealSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid input' };
  }
  const row = await addGuestMeal(parsed.data);
  revalidatePath('/admin');
  revalidatePath('/receipt');
  return { ok: true as const, row };
}

export async function removeGuestMealAction(id: number) {
  await requireAdminApi();
  const parsed = z.coerce.number().int().positive().safeParse(id);
  if (!parsed.success) {
    return { ok: false as const, error: 'Invalid input' };
  }
  await removeGuestMeal(parsed.data);
  revalidatePath('/admin');
  revalidatePath('/receipt');
  return { ok: true as const };
}

export async function downloadGuestMealsCsvAction() {
  await requireAdminApi();
  const csv = await generateGuestMealsCsv();
  return { ok: true as const, csv };
}

export async function pushBackupToDriveAction(): Promise<
  { ok: true } | { ok: false; reason: 'NOT_CONFIGURED' | 'FAILED' }
> {
  await requireAdminApi();
  const webhookUrl = process.env.ADMIN_DRIVE_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return { ok: false, reason: 'NOT_CONFIGURED' };
  }
  try {
    const json = await generateLocalBackupJson();
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: json,
    });
    if (!res.ok) return { ok: false, reason: 'FAILED' };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'FAILED' };
  }
}
