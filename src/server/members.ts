import 'server-only';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { istToday } from '@/lib/dates';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb, saveDemoDb } from './demo-store';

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
      .select('id, name, room, join_date, left_date')
      .is('left_date', null)
      .order('id', { ascending: true });
    if (error) throw new Error(error.message);
    const list = (data ?? []) as MemberSummary[];
    if (!q) return list;
    return list.filter(
      (m) =>
        String(m.id).includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.room.toLowerCase().includes(q)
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
    }))
    .sort((a, b) => a.id - b.id);

  if (!q) return list;
  return list.filter(
    (m) =>
      String(m.id).includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.room.toLowerCase().includes(q)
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
  room: string
): Promise<{ student: MemberSummary; pin: string }> {
  const pin = generateRandomPin();
  const pinHash = await bcrypt.hash(pin, BCRYPT_COST);
  const joinDate = istToday();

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
      })
      .select('id, name, room, join_date, left_date')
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
    notices_read_at: nowIso,
    created_at: nowIso,
  });
  saveDemoDb();
  await writeAudit('create_member', { id, name: name.trim(), room: room.trim() });
  return {
    student: { id, name: name.trim(), room: room.trim(), join_date: joinDate, left_date: null },
    pin,
  };
}

export async function updateMember(id: number, name: string, room: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { error } = await sb
      .from('students')
      .update({ name: name.trim(), room: room.trim() })
      .eq('id', id)
      .is('left_date', null);
    if (error) throw new Error(error.message);
  } else {
    const db = getDemoDb();
    const row = db.students.find((s) => s.id === id && s.left_date === null);
    if (row) {
      row.name = name.trim();
      row.room = room.trim();
      saveDemoDb();
    }
  }
  await writeAudit('update_member', { id, name: name.trim(), room: room.trim() });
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
