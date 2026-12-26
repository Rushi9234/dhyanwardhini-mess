import 'server-only';
import { addDays, istNowParts, istToday, monthBounds } from '@/lib/dates';
import { getSupabase, isSupabaseConfigured } from './db';
import { demoMealOpen, demoSetMyAbsence, getDemoDb, saveDemoDb } from './demo-store';
import type { AbsenceRow, ClosureRow, Meal, MenuRow, NoticeRow, StudentRow } from './types';

export interface TodayPageData {
  today: string;
  serverNowIso: string;
  lunchDeadline: string; // HH:MM
  dinnerDeadline: string; // HH:MM
  menus: Record<string, { lunch: string; dinner: string }>;
  closures: string[]; // "YYYY-MM-DD|meal"
  absences: { date: string; meal: Meal; markedBy: 'student' | 'admin' }[];
  openMeals: string[]; // "YYYY-MM-DD|meal"
  unreadNotices: number;
  notices: NoticeRow[];
}

function hhmm(timeStr: string): string {
  return timeStr.slice(0, 5);
}

function isMealOpenLocal(
  date: string,
  meal: Meal,
  lunchDeadline: string,
  dinnerDeadline: string,
  now: Date
): boolean {
  const parts = istNowParts(now);
  if (date > parts.date) return true;
  if (date < parts.date) return false;
  const deadline = meal === 'lunch' ? lunchDeadline : dinnerDeadline;
  const [dh, dm] = deadline.split(':').map(Number);
  const nowSec = parts.hours * 3600 + parts.minutes * 60 + parts.seconds;
  const deadSec = dh * 3600 + dm * 60;
  return nowSec < deadSec;
}

export async function getStudentTodayData(student: StudentRow): Promise<TodayPageData> {
  const now = new Date();
  const today = istToday(now);
  const end = addDays(today, 7);

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [settingsRes, menusRes, closuresRes, absRes, noticesRes] = await Promise.all([
      sb.from('settings').select('lunch_deadline, dinner_deadline').eq('id', true).single(),
      sb.from('menus').select('meal_date, meal, items').gte('meal_date', today).lte('meal_date', end),
      sb.from('closures').select('meal_date, meal').gte('meal_date', today).lte('meal_date', end),
      sb
        .from('absences')
        .select('meal_date, meal, marked_by')
        .eq('student_id', student.id)
        .gte('meal_date', today)
        .lte('meal_date', end),
      sb.from('notices').select('*').order('created_at', { ascending: false }).limit(20),
    ]);

    const lunchDeadline = hhmm(settingsRes.data?.lunch_deadline ?? '10:30:00');
    const dinnerDeadline = hhmm(settingsRes.data?.dinner_deadline ?? '17:30:00');

    const menus: Record<string, { lunch: string; dinner: string }> = {};
    for (const row of (menusRes.data ?? []) as MenuRow[]) {
      if (!menus[row.meal_date]) menus[row.meal_date] = { lunch: '', dinner: '' };
      menus[row.meal_date][row.meal] = row.items;
    }

    const closures = ((closuresRes.data ?? []) as ClosureRow[]).map(
      (c) => `${c.meal_date}|${c.meal}`
    );

    const absences = ((absRes.data ?? []) as AbsenceRow[]).map((a) => ({
      date: a.meal_date,
      meal: a.meal,
      markedBy: a.marked_by,
    }));

    const openMeals: string[] = [];
    for (let i = 0; i <= 7; i++) {
      const d = addDays(today, i);
      for (const m of ['lunch', 'dinner'] as Meal[]) {
        if (
          !closures.includes(`${d}|${m}`) &&
          isMealOpenLocal(d, m, lunchDeadline, dinnerDeadline, now)
        ) {
          openMeals.push(`${d}|${m}`);
        }
      }
    }

    const notices = (noticesRes.data ?? []) as NoticeRow[];
    const unreadNotices = notices.filter((n) => n.created_at > student.notices_read_at).length;

    return {
      today,
      serverNowIso: now.toISOString(),
      lunchDeadline,
      dinnerDeadline,
      menus,
      closures,
      absences,
      openMeals,
      unreadNotices,
      notices,
    };
  }

  const db = getDemoDb();
  const lunchDeadline = hhmm(db.settings.lunch_deadline);
  const dinnerDeadline = hhmm(db.settings.dinner_deadline);
  const menus: Record<string, { lunch: string; dinner: string }> = {};
  for (const row of db.menus) {
    if (row.meal_date >= today && row.meal_date <= end) {
      if (!menus[row.meal_date]) menus[row.meal_date] = { lunch: '', dinner: '' };
      menus[row.meal_date][row.meal] = row.items;
    }
  }

  const closures = db.closures
    .filter((c) => c.meal_date >= today && c.meal_date <= end)
    .map((c) => `${c.meal_date}|${c.meal}`);

  const absences = db.absences
    .filter((a) => a.student_id === student.id && a.meal_date >= today && a.meal_date <= end)
    .map((a) => ({ date: a.meal_date, meal: a.meal, markedBy: a.marked_by }));

  const openMeals: string[] = [];
  for (let i = 0; i <= 7; i++) {
    const d = addDays(today, i);
    for (const m of ['lunch', 'dinner'] as Meal[]) {
      if (!closures.includes(`${d}|${m}`) && demoMealOpen(d, m, now)) {
        openMeals.push(`${d}|${m}`);
      }
    }
  }

  const notices = [...db.notices].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
  const unreadNotices = notices.filter((n) => n.created_at > student.notices_read_at).length;

  return {
    today,
    serverNowIso: now.toISOString(),
    lunchDeadline,
    dinnerDeadline,
    menus,
    closures,
    absences,
    openMeals,
    unreadNotices,
    notices,
  };
}

export async function setMyAbsence(
  studentId: number,
  from: string,
  to: string,
  meals: Meal[],
  absent: boolean
): Promise<
  | { ok: true; changed: number }
  | { ok: false; code: 'DEADLINE_PASSED' | 'BAD_RANGE' | 'NO_STUDENT' | 'ABSENCE_LOCKED' }
> {
  if (!absent) {
    return { ok: false, code: 'ABSENCE_LOCKED' };
  }
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb.rpc('set_my_absence', {
      p_student: studentId,
      p_from: from,
      p_to: to,
      p_meals: meals,
      p_absent: absent,
    });

    if (error) {
      const msg = error.message || '';
      if (msg.includes('ABSENCE_LOCKED')) return { ok: false, code: 'ABSENCE_LOCKED' };
      if (msg.includes('BAD_RANGE')) return { ok: false, code: 'BAD_RANGE' };
      if (msg.includes('NO_STUDENT')) return { ok: false, code: 'NO_STUDENT' };
      if (msg.includes('DEADLINE_PASSED')) return { ok: false, code: 'DEADLINE_PASSED' };
      throw new Error(error.message);
    }

    return { ok: true, changed: Number(data ?? 0) };
  }

  try {
    const changed = demoSetMyAbsence(studentId, from, to, meals, absent);
    return { ok: true, changed };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (
      msg === 'BAD_RANGE' ||
      msg === 'NO_STUDENT' ||
      msg === 'DEADLINE_PASSED' ||
      msg === 'ABSENCE_LOCKED'
    ) {
      return { ok: false, code: msg };
    }
    throw err;
  }
}

export async function getStudentLeaveData(student: StudentRow) {
  const now = new Date();
  const today = istToday(now);

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [settingsRes, absRes, closuresRes] = await Promise.all([
      sb.from('settings').select('lunch_deadline, dinner_deadline').eq('id', true).single(),
      sb
        .from('absences')
        .select('meal_date, meal, marked_by')
        .eq('student_id', student.id)
        .gte('meal_date', today)
        .order('meal_date', { ascending: true }),
      sb.from('closures').select('meal_date, meal').gte('meal_date', today),
    ]);

    const lunchDeadline = hhmm(settingsRes.data?.lunch_deadline ?? '10:30:00');
    const dinnerDeadline = hhmm(settingsRes.data?.dinner_deadline ?? '17:30:00');
    const closureSet = new Set(
      ((closuresRes.data ?? []) as ClosureRow[]).map((c) => `${c.meal_date}|${c.meal}`)
    );

    const items = ((absRes.data ?? []) as AbsenceRow[]).map((a) => ({
      date: a.meal_date,
      meal: a.meal,
      markedBy: a.marked_by,
      canCancel:
        !closureSet.has(`${a.meal_date}|${a.meal}`) &&
        isMealOpenLocal(a.meal_date, a.meal, lunchDeadline, dinnerDeadline, now),
    }));

    return { today, items };
  }

  const db = getDemoDb();
  const closureSet = new Set(db.closures.map((c) => `${c.meal_date}|${c.meal}`));
  const items = db.absences
    .filter((a) => a.student_id === student.id && a.meal_date >= today)
    .sort((a, b) => a.meal_date.localeCompare(b.meal_date))
    .map((a) => ({
      date: a.meal_date,
      meal: a.meal,
      markedBy: a.marked_by,
      canCancel: !closureSet.has(`${a.meal_date}|${a.meal}`) && demoMealOpen(a.meal_date, a.meal, now),
    }));

  return { today, items };
}

export async function getStudentMonthData(student: StudentRow, monthOffset: number) {
  const today = istToday();
  const bounds = monthBounds(today, monthOffset);

  let absences: { meal_date: string; meal: Meal }[] = [];
  let closures: { meal_date: string; meal: Meal }[] = [];

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [absRes, closRes] = await Promise.all([
      sb
        .from('absences')
        .select('meal_date, meal')
        .eq('student_id', student.id)
        .gte('meal_date', bounds.firstDay)
        .lte('meal_date', bounds.lastDay),
      sb
        .from('closures')
        .select('meal_date, meal')
        .gte('meal_date', bounds.firstDay)
        .lte('meal_date', bounds.lastDay),
    ]);
    absences = (absRes.data ?? []) as { meal_date: string; meal: Meal }[];
    closures = (closRes.data ?? []) as { meal_date: string; meal: Meal }[];
  } else {
    const db = getDemoDb();
    absences = db.absences.filter(
      (a) =>
        a.student_id === student.id &&
        a.meal_date >= bounds.firstDay &&
        a.meal_date <= bounds.lastDay
    );
    closures = db.closures.filter(
      (c) => c.meal_date >= bounds.firstDay && c.meal_date <= bounds.lastDay
    );
  }

  const absSet = new Set(absences.map((a) => `${a.meal_date}|${a.meal}`));
  const closSet = new Set(closures.map((c) => `${c.meal_date}|${c.meal}`));

  let presentCount = 0;
  let absentCount = 0;

  const days = bounds.days.map((d) => {
    const activeDay =
      d <= today &&
      d >= student.join_date &&
      (student.left_date === null || d < student.left_date);

    const lunchStatus = !activeDay || closSet.has(`${d}|lunch`)
      ? ('none' as const)
      : absSet.has(`${d}|lunch`)
      ? ('absent' as const)
      : ('present' as const);

    const dinnerStatus = !activeDay || closSet.has(`${d}|dinner`)
      ? ('none' as const)
      : absSet.has(`${d}|dinner`)
      ? ('absent' as const)
      : ('present' as const);

    if (lunchStatus === 'present') presentCount++;
    if (lunchStatus === 'absent') absentCount++;
    if (dinnerStatus === 'present') presentCount++;
    if (dinnerStatus === 'absent') absentCount++;

    return {
      date: d,
      dayNumber: Number(d.slice(8, 10)),
      lunch: lunchStatus,
      dinner: dinnerStatus,
    };
  });

  return {
    today,
    monthOffset,
    labelDate: bounds.labelDate,
    leadingEmpty: bounds.leadingEmpty,
    days,
    presentCount,
    absentCount,
  };
}

export async function markNoticesRead(studentId: number): Promise<void> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    await sb.from('students').update({ notices_read_at: nowIso }).eq('id', studentId);
    return;
  }
  const db = getDemoDb();
  const row = db.students.find((s) => s.id === studentId);
  if (row) {
    row.notices_read_at = nowIso;
    saveDemoDb();
  }
}
