import 'server-only';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb, saveDemoDb } from './demo-store';
import type { GuestMealRow, Meal } from './types';

function csvEscape(val: string | number): string {
  const s = String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function listGuestMeals(limit = 50): Promise<(GuestMealRow & { student_name: string })[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('guest_meals')
      .select('id, student_id, guest_name, meal_date, meal, count, rate, created_at')
      .order('meal_date', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    const ids = [...new Set(data.map((r) => r.student_id))];
    const { data: students } = await sb.from('students').select('id, name').in('id', ids);
    const nameMap = new Map<number, string>((students ?? []).map((s) => [s.id as number, s.name as string]));
    return (data as GuestMealRow[]).map((r) => ({
      ...r,
      student_name: nameMap.get(r.student_id) ?? `#${r.student_id}`,
    }));
  }

  const db = getDemoDb();
  const rows = [...(db.guestMeals ?? [])]
    .sort((a, b) => (a.meal_date === b.meal_date ? b.id - a.id : b.meal_date.localeCompare(a.meal_date)))
    .slice(0, limit);
  const nameMap = new Map<number, string>(db.students.map((s) => [s.id, s.name]));
  return rows.map((r) => ({
    ...r,
    student_name: nameMap.get(r.student_id) ?? `#${r.student_id}`,
  }));
}

export async function listStudentGuestMeals(studentId: number): Promise<GuestMealRow[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('guest_meals')
      .select('id, student_id, guest_name, meal_date, meal, count, rate, created_at')
      .eq('student_id', studentId)
      .order('meal_date', { ascending: false });
    if (error || !data) return [];
    return data as GuestMealRow[];
  }

  const db = getDemoDb();
  return [...(db.guestMeals ?? [])]
    .filter((r) => r.student_id === studentId)
    .sort((a, b) => (a.meal_date === b.meal_date ? b.id - a.id : b.meal_date.localeCompare(a.meal_date)));
}

export async function addGuestMeal(input: {
  studentId: number;
  guestName: string;
  date: string;
  meal: Meal;
  count: number;
  rate: number;
}): Promise<GuestMealRow> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('guest_meals')
      .insert({
        student_id: input.studentId,
        guest_name: input.guestName,
        meal_date: input.date,
        meal: input.meal,
        count: input.count,
        rate: input.rate,
        created_at: nowIso,
      })
      .select('id, student_id, guest_name, meal_date, meal, count, rate, created_at')
      .single();
    if (error || !data) {
      throw new Error('Could not save guest meal');
    }
    return data as GuestMealRow;
  }

  const db = getDemoDb();
  if (!db.guestMeals) db.guestMeals = [];
  const nextId = db.nextGuestMealId ?? (db.guestMeals.reduce((m, r) => Math.max(m, r.id), 0) + 1);
  const row: GuestMealRow = {
    id: nextId,
    student_id: input.studentId,
    guest_name: input.guestName,
    meal_date: input.date,
    meal: input.meal,
    count: input.count,
    rate: input.rate,
    created_at: nowIso,
  };
  db.guestMeals.push(row);
  db.nextGuestMealId = nextId + 1;
  saveDemoDb();
  return row;
}

export async function removeGuestMeal(id: number): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    await sb.from('guest_meals').delete().eq('id', id);
    return;
  }

  const db = getDemoDb();
  if (!db.guestMeals) return;
  db.guestMeals = db.guestMeals.filter((r) => r.id !== id);
  saveDemoDb();
}

export async function generateGuestMealsCsv(): Promise<string> {
  const rows = await listGuestMeals(1000);
  const header = ['Date', 'Meal', 'Student ID', 'Student Name', 'Guest Name', 'Plates', 'Rate', 'Total'];
  const lines = rows.map((r) =>
    [
      csvEscape(r.meal_date),
      csvEscape(r.meal),
      csvEscape(r.student_id),
      csvEscape(r.student_name),
      csvEscape(r.guest_name),
      csvEscape(r.count),
      csvEscape(r.rate),
      csvEscape(r.count * r.rate),
    ].join(',')
  );
  return '\uFEFF' + [header.join(','), ...lines].join('\r\n');
}
