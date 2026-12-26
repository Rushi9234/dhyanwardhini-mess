import 'server-only';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { addDays, istToday } from '@/lib/dates';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb, saveDemoDb } from './demo-store';
import type { Meal } from './types';

const BCRYPT_COST = 12;

export function generateRandomPin(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export interface MemberSummary {
  id: number;
  name: string;
  room: string;
  join_date: string;
  left_date: string | null;
  is_admin: boolean;
  monthly_fee: number;
  fees_paid: number;
  fee_due_date: string | null;
  phone: string;
  email: string;
  last_renewal_date: string | null;
}

async function writeAudit(action: string, details: Record<string, unknown>) {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    await sb.from('audit_log').insert({ action, details });
    return;
  }
  const db = getDemoDb();
  db.auditLog.push({
    id: db.nextAuditId++,
    action,
    details,
    created_at: new Date().toISOString(),
  });
  saveDemoDb();
}

export async function listActiveMembers(query?: string): Promise<MemberSummary[]> {
  const q = (query ?? '').trim().toLowerCase();

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('students')
      .select(
        'id, name, room, join_date, left_date, is_admin, monthly_fee, fees_paid, fee_due_date, phone, email, last_renewal_date'
      )
      .is('left_date', null)
      .order('id', { ascending: true });
    if (error) throw new Error(error.message);
    const list = (data ?? []) as MemberSummary[];
    if (!q) return list;
    return list.filter(
      (m) =>
        String(m.id).includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.room.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
    );
  }

  const db = getDemoDb();
  const list = db.students
    .filter((s) => s.left_date === null)
    .map((s) => ({
      id: s.id,
      name: s.name,
      room: s.room,
      join_date: s.join_date,
      left_date: s.left_date,
      is_admin: s.is_admin,
      monthly_fee: s.monthly_fee,
      fees_paid: s.fees_paid,
      fee_due_date: s.fee_due_date,
      phone: s.phone,
      email: s.email,
      last_renewal_date: s.last_renewal_date,
    }))
    .sort((a, b) => a.id - b.id);

  if (!q) return list;
  return list.filter(
    (m) =>
      String(m.id).includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.room.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q)
  );
}

export async function getNextStudentIdPreview(): Promise<number> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('students')
      .select('id')
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data?.id ?? 0) + 1;
  }
  return getDemoDb().nextStudentId;
}

export async function createMember(
  name: string,
  room: string,
  options?: {
    monthlyFee?: number;
    feesPaid?: number;
    feeDueDate?: string | null;
    phone?: string;
    email?: string;
    lastRenewalDate?: string | null;
    isAdmin?: boolean;
  }
): Promise<{ student: MemberSummary; pin: string }> {
  const pin = generateRandomPin();
  const pinHash = await bcrypt.hash(pin, BCRYPT_COST);
  const joinDate = istToday();
  const monthlyFee = options?.monthlyFee ?? 0;
  const feesPaid = options?.feesPaid ?? 0;
  const feeDueDate = options?.feeDueDate || null;
  const phone = (options?.phone ?? '').trim();
  const email = (options?.email ?? '').trim();
  const lastRenewalDate = options?.lastRenewalDate || null;
  const isAdmin = options?.isAdmin ?? false;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('students')
      .insert({
        name: name.trim(),
        room: room.trim(),
        pin_hash: pinHash,
        must_change_pin: true,
        join_date: joinDate,
        is_admin: isAdmin,
        monthly_fee: monthlyFee,
        fees_paid: feesPaid,
        fee_due_date: feeDueDate,
        phone,
        email,
        last_renewal_date: lastRenewalDate,
      })
      .select(
        'id, name, room, join_date, left_date, is_admin, monthly_fee, fees_paid, fee_due_date, phone, email, last_renewal_date'
      )
      .single();
    if (error) throw new Error(error.message);
    const student = data as MemberSummary;
    await writeAudit('create_member', { id: student.id, name: student.name, room: student.room });
    return { student, pin };
  }

  const db = getDemoDb();
  const id = db.nextStudentId++;
  const nowIso = new Date().toISOString();
  db.students.push({
    id,
    name: name.trim(),
    room: room.trim(),
    pin_hash: pinHash,
    must_change_pin: true,
    session_version: 1,
    lang: 'en',
    join_date: joinDate,
    left_date: null,
    is_admin: isAdmin,
    monthly_fee: monthlyFee,
    fees_paid: feesPaid,
    fee_due_date: feeDueDate,
    phone,
    email,
    last_renewal_date: lastRenewalDate,
    notices_read_at: nowIso,
    created_at: nowIso,
  });
  saveDemoDb();
  await writeAudit('create_member', { id, name: name.trim(), room: room.trim() });
  return {
    student: {
      id,
      name: name.trim(),
      room: room.trim(),
      join_date: joinDate,
      left_date: null,
      is_admin: isAdmin,
      monthly_fee: monthlyFee,
      fees_paid: feesPaid,
      fee_due_date: feeDueDate,
      phone,
      email,
      last_renewal_date: lastRenewalDate,
    },
    pin,
  };
}

export async function updateMember(
  id: number,
  name: string,
  room: string,
  options?: {
    monthlyFee?: number;
    feesPaid?: number;
    feeDueDate?: string | null;
    phone?: string;
    email?: string;
    lastRenewalDate?: string | null;
    isAdmin?: boolean;
  }
): Promise<void> {
  const updates: Record<string, unknown> = {
    name: name.trim(),
    room: room.trim(),
  };
  if (options?.monthlyFee !== undefined) updates.monthly_fee = options.monthlyFee;
  if (options?.feesPaid !== undefined) updates.fees_paid = options.feesPaid;
  if (options?.feeDueDate !== undefined) updates.fee_due_date = options.feeDueDate || null;
  if (options?.phone !== undefined) updates.phone = options.phone.trim();
  if (options?.email !== undefined) updates.email = options.email.trim();
  if (options?.lastRenewalDate !== undefined) updates.last_renewal_date = options.lastRenewalDate || null;
  if (options?.isAdmin !== undefined) updates.is_admin = options.isAdmin;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { error } = await sb
      .from('students')
      .update(updates)
      .eq('id', id)
      .is('left_date', null);
    if (error) throw new Error(error.message);
  } else {
    const db = getDemoDb();
    const row = db.students.find((s) => s.id === id && s.left_date === null);
    if (row) {
      row.name = name.trim();
      row.room = room.trim();
      if (options?.monthlyFee !== undefined) row.monthly_fee = options.monthlyFee;
      if (options?.feesPaid !== undefined) row.fees_paid = options.feesPaid;
      if (options?.feeDueDate !== undefined) row.fee_due_date = options.feeDueDate || null;
      if (options?.phone !== undefined) row.phone = options.phone.trim();
      if (options?.email !== undefined) row.email = options.email.trim();
      if (options?.lastRenewalDate !== undefined) row.last_renewal_date = options.lastRenewalDate || null;
      if (options?.isAdmin !== undefined) row.is_admin = options.isAdmin;
      saveDemoDb();
    }
  }
  await writeAudit('update_member', { id, ...updates });
}

export async function getStudentHistoryForAdmin(
  studentId: number,
  days = 14
): Promise<{
  date: string;
  lunchAbsent: boolean;
  dinnerAbsent: boolean;
}[]> {
  const today = istToday();
  const from = addDays(today, -(days - 1));
  const absSet = new Set<string>();

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('absences')
      .select('meal_date, meal')
      .eq('student_id', studentId)
      .gte('meal_date', from)
      .lte('meal_date', today);
    for (const r of (data ?? []) as { meal_date: string; meal: Meal }[]) {
      absSet.add(`${r.meal_date}|${r.meal}`);
    }
  } else {
    const db = getDemoDb();
    for (const a of db.absences) {
      if (a.student_id === studentId && a.meal_date >= from && a.meal_date <= today) {
        absSet.add(`${a.meal_date}|${a.meal}`);
      }
    }
  }

  const out: { date: string; lunchAbsent: boolean; dinnerAbsent: boolean }[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(today, -i);
    out.push({
      date: d,
      lunchAbsent: absSet.has(`${d}|lunch`),
      dinnerAbsent: absSet.has(`${d}|dinner`),
    });
  }
  return out;
}

export async function toggleMemberAdmin(id: number, isAdmin: boolean): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { error } = await sb
      .from('students')
      .update({ is_admin: isAdmin })
      .eq('id', id)
      .is('left_date', null);
    if (error) throw new Error(error.message);
  } else {
    const db = getDemoDb();
    const row = db.students.find((s) => s.id === id && s.left_date === null);
    if (row) {
      row.is_admin = isAdmin;
      saveDemoDb();
    }
  }
  await writeAudit('toggle_member_admin', { id, isAdmin });
}

export async function markMemberPaid(id: number): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data: existing, error: fetchErr } = await sb
      .from('students')
      .select('monthly_fee')
      .eq('id', id)
      .is('left_date', null)
      .single();
    if (fetchErr || !existing) throw new Error('Student not found');

    const { error } = await sb
      .from('students')
      .update({ fees_paid: existing.monthly_fee })
      .eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit('mark_member_paid', { id, amount: existing.monthly_fee });
    return;
  }

  const db = getDemoDb();
  const row = db.students.find((s) => s.id === id && s.left_date === null);
  if (!row) throw new Error('Student not found');
  row.fees_paid = row.monthly_fee;
  saveDemoDb();
  await writeAudit('mark_member_paid', { id, amount: row.monthly_fee });
}

export async function resetMemberPin(id: number): Promise<{ pin: string; name: string }> {
  const pin = generateRandomPin();
  const pinHash = await bcrypt.hash(pin, BCRYPT_COST);

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data: existing, error: fetchErr } = await sb
      .from('students')
      .select('name, session_version')
      .eq('id', id)
      .is('left_date', null)
      .single();
    if (fetchErr || !existing) throw new Error('Student not found');

    const { error } = await sb
      .from('students')
      .update({
        pin_hash: pinHash,
        must_change_pin: true,
        session_version: existing.session_version + 1,
      })
      .eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit('reset_pin', { id });
    return { pin, name: existing.name };
  }

  const db = getDemoDb();
  const row = db.students.find((s) => s.id === id && s.left_date === null);
  if (!row) throw new Error('Student not found');
  row.pin_hash = pinHash;
  row.must_change_pin = true;
  row.session_version += 1;
  saveDemoDb();
  await writeAudit('reset_pin', { id });
  return { pin, name: row.name };
}

export async function deleteMember(id: number): Promise<{ name: string }> {
  const leftDate = istToday();

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data: existing, error: fetchErr } = await sb
      .from('students')
      .select('name, session_version')
      .eq('id', id)
      .is('left_date', null)
      .single();
    if (fetchErr || !existing) throw new Error('Student not found');

    const { error } = await sb
      .from('students')
      .update({
        left_date: leftDate,
        session_version: existing.session_version + 1,
      })
      .eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit('delete_member', { id, left_date: leftDate });
    return { name: existing.name };
  }

  const db = getDemoDb();
  const row = db.students.find((s) => s.id === id && s.left_date === null);
  if (!row) throw new Error('Student not found');
  row.left_date = leftDate;
  row.session_version += 1;
  saveDemoDb();
  await writeAudit('delete_member', { id, left_date: leftDate });
  return { name: row.name };
}

export async function undoDeleteMember(id: number): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { error } = await sb
      .from('students')
      .update({ left_date: null })
      .eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const db = getDemoDb();
    const row = db.students.find((s) => s.id === id);
    if (row) {
      row.left_date = null;
      saveDemoDb();
    }
  }
  await writeAudit('undo_delete_member', { id });
}

export async function importMembersCsv(
  rows: { name: string; room: string }[]
): Promise<{ id: number; name: string; room: string; pin: string }[]> {
  const results: { id: number; name: string; room: string; pin: string }[] = [];
  for (const r of rows) {
    const created = await createMember(r.name, r.room);
    results.push({
      id: created.student.id,
      name: created.student.name,
      room: created.student.room,
      pin: created.pin,
    });
  }
  await writeAudit('import_members_csv', { count: results.length });
  return results;
}
