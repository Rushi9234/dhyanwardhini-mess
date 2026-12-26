import 'server-only';
import { addDays, diffDays, istNowParts, istToday, weekdayIndex } from '@/lib/dates';
import { parseIds } from '@/lib/parse-ids';
import { getSupabase, isSupabaseConfigured } from './db';
import { demoAdminSetAbsence, demoDailyCounts, getDemoDb } from './demo-store';
import type { DailyCountRow, Meal } from './types';

export interface AbsenteeChip {
  id: number;
  name: string;
  room: string;
}

export interface DashboardData {
  today: string;
  selectedDate: string;
  tomorrow: string;
  daysRange: 7 | 14 | 30;
  lunchDeadline: string;
  dinnerDeadline: string;
  lunchOpen: boolean;
  dinnerOpen: boolean;
  dayLunch: DailyCountRow;
  dayDinner: DailyCountRow;
  lunchAbsentees: AbsenteeChip[];
  dinnerAbsentees: AbsenteeChip[];
  tomorrowLunch: DailyCountRow;
  tomorrowDinner: DailyCountRow;
  chartDays: {
    date: string;
    lunchAbsent: number;
    dinnerAbsent: number;
    closedLunch: boolean;
    closedDinner: boolean;
  }[];
  weekdayAverages: {
    weekday: number; // 0..6
    avgAbsent: number;
  }[];
  topAbsentStudents: {
    id: number;
    name: string;
    room: string;
    meals: number;
  }[];
  feeSummary: {
    collected: number;
    pending: number;
    dueSoonCount: number;
  };
  hasData: boolean;
}

function isMealOpenNow(date: string, meal: Meal, lunchDead: string, dinnerDead: string): boolean {
  const parts = istNowParts(new Date());
  if (date > parts.date) return true;
  if (date < parts.date) return false;
  const dead = meal === 'lunch' ? lunchDead : dinnerDead;
  const [dh, dm] = dead.split(':').map(Number);
  return parts.hours * 3600 + parts.minutes * 60 + parts.seconds < dh * 3600 + dm * 60;
}

export async function previewMarkIds(rawIds: string): Promise<{
  parsed: { id: number; name: string; room: string }[];
  missing: number[];
  bad: string[];
}> {
  const { ids, bad } = parseIds(rawIds);
  if (ids.length === 0) {
    return { parsed: [], missing: [], bad };
  }

  let active: { id: number; name: string; room: string }[] = [];
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('students')
      .select('id, name, room')
      .in('id', ids)
      .is('left_date', null);
    active = (data ?? []) as { id: number; name: string; room: string }[];
  } else {
    const db = getDemoDb();
    const idSet = new Set(ids);
    active = db.students
      .filter((s) => idSet.has(s.id) && s.left_date === null)
      .map((s) => ({ id: s.id, name: s.name, room: s.room }));
  }

  const map = new Map(active.map((s) => [s.id, s]));
  const parsed: { id: number; name: string; room: string }[] = [];
  const missing: number[] = [];

  for (const id of ids) {
    const found = map.get(id);
    if (found) parsed.push(found);
    else missing.push(id);
  }

  return { parsed, missing, bad };
}

export async function adminMarkAbsences(
  rawIds: string,
  date: string,
  meals: Meal[],
  absent: boolean
): Promise<{ done: number[]; missing: number[]; bad: string[] }> {
  const { ids, bad } = parseIds(rawIds);
  if (ids.length === 0) {
    return { done: [], missing: [], bad };
  }

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb.rpc('admin_set_absence', {
      p_ids: ids,
      p_date: date,
      p_meals: meals,
      p_absent: absent,
    });
    if (error) throw new Error(error.message);
    const res = data as { done: number[]; missing: number[] };
    return { done: res.done ?? [], missing: res.missing ?? [], bad };
  }

  const res = demoAdminSetAbsence(ids, date, meals, absent);
  return { ...res, bad };
}

export async function getMarkGridData(date: string): Promise<{
  students: { id: number; name: string; room: string }[];
  lunchAbsentIds: number[];
  dinnerAbsentIds: number[];
}> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [studRes, absRes] = await Promise.all([
      sb
        .from('students')
        .select('id, name, room')
        .lte('join_date', date)
        .or(`left_date.is.null,left_date.gt.${date}`)
        .order('id', { ascending: true }),
      sb.from('absences').select('student_id, meal').eq('meal_date', date),
    ]);
    const students = (studRes.data ?? []) as { id: number; name: string; room: string }[];
    const lunchAbsentIds: number[] = [];
    const dinnerAbsentIds: number[] = [];
    for (const a of absRes.data ?? []) {
      if (a.meal === 'lunch') lunchAbsentIds.push(a.student_id);
      if (a.meal === 'dinner') dinnerAbsentIds.push(a.student_id);
    }
    return { students, lunchAbsentIds, dinnerAbsentIds };
  }

  const db = getDemoDb();
  const students = db.students
    .filter((s) => s.join_date <= date && (s.left_date === null || date < s.left_date))
    .map((s) => ({ id: s.id, name: s.name, room: s.room }))
    .sort((a, b) => a.id - b.id);

  const lunchAbsentIds = db.absences
    .filter((a) => a.meal_date === date && a.meal === 'lunch')
    .map((a) => a.student_id);
  const dinnerAbsentIds = db.absences
    .filter((a) => a.meal_date === date && a.meal === 'dinner')
    .map((a) => a.student_id);

  return { students, lunchAbsentIds, dinnerAbsentIds };
}

async function fetchDailyCounts(from: string, to: string): Promise<DailyCountRow[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb.rpc('daily_counts', {
      p_from: from,
      p_to: to,
    });
    if (error) throw new Error(error.message);
    return (data ?? []) as DailyCountRow[];
  }
  return demoDailyCounts(from, to);
}

export async function getDashboardData(
  selectedDateInput?: string,
  daysRange: 7 | 14 | 30 = 14
): Promise<DashboardData> {
  const today = istToday();
  const selectedDate = selectedDateInput || today;
  const tomorrow = addDays(today, 1);
  const chartFrom = addDays(today, -(daysRange - 1));

  let lunchDeadline = '10:30';
  let dinnerDeadline = '17:30';

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('settings')
      .select('lunch_deadline, dinner_deadline')
      .eq('id', true)
      .single();
    if (data) {
      lunchDeadline = data.lunch_deadline.slice(0, 5);
      dinnerDeadline = data.dinner_deadline.slice(0, 5);
    }
  } else {
    const db = getDemoDb();
    lunchDeadline = db.settings.lunch_deadline.slice(0, 5);
    dinnerDeadline = db.settings.dinner_deadline.slice(0, 5);
  }

  const minDate = [chartFrom, selectedDate, tomorrow].sort()[0];
  const maxDate = [today, selectedDate, tomorrow].sort().reverse()[0];

  const [allCounts, dayGrid, rangeAbsences] = await Promise.all([
    fetchDailyCounts(minDate, maxDate),
    getMarkGridData(selectedDate),
    (async () => {
      if (isSupabaseConfigured()) {
        const sb = getSupabase();
        const { data } = await sb
          .from('absences')
          .select('student_id, meal_date, meal, students!inner(id, name, room, join_date, left_date)')
          .gte('meal_date', chartFrom)
          .lte('meal_date', today);
        return (data ?? []) as unknown as {
          student_id: number;
          meal_date: string;
          meal: Meal;
          students: { id: number; name: string; room: string; join_date: string; left_date: string | null };
        }[];
      }
      const db = getDemoDb();
      const sMap = new Map(db.students.map((s) => [s.id, s]));
      return db.absences
        .filter((a) => a.meal_date >= chartFrom && a.meal_date <= today)
        .map((a) => ({
          student_id: a.student_id,
          meal_date: a.meal_date,
          meal: a.meal,
          students: sMap.get(a.student_id)!,
        }))
        .filter((x) => Boolean(x.students));
    })(),
  ]);

  const countMap = new Map<string, DailyCountRow>();
  for (const row of allCounts) {
    countMap.set(`${row.meal_date}|${row.meal}`, row);
  }

  const fallbackRow = (d: string, m: Meal): DailyCountRow => ({
    meal_date: d,
    meal: m,
    total: 0,
    absent: 0,
    present: 0,
    closed: false,
  });

  const dayLunch = countMap.get(`${selectedDate}|lunch`) ?? fallbackRow(selectedDate, 'lunch');
  const dayDinner = countMap.get(`${selectedDate}|dinner`) ?? fallbackRow(selectedDate, 'dinner');
  const tomorrowLunch = countMap.get(`${tomorrow}|lunch`) ?? fallbackRow(tomorrow, 'lunch');
  const tomorrowDinner = countMap.get(`${tomorrow}|dinner`) ?? fallbackRow(tomorrow, 'dinner');

  const studentMap = new Map(dayGrid.students.map((s) => [s.id, s]));
  const lunchAbsentees = dayGrid.lunchAbsentIds
    .map((id) => studentMap.get(id))
    .filter((s): s is AbsenteeChip => Boolean(s));
  const dinnerAbsentees = dayGrid.dinnerAbsentIds
    .map((id) => studentMap.get(id))
    .filter((s): s is AbsenteeChip => Boolean(s));

  const chartDays: DashboardData['chartDays'] = [];
  const weekdayTotals = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }));
  const closedKeys = new Set<string>();

  for (let i = 0; i < daysRange; i++) {
    const d = addDays(chartFrom, i);
    const l = countMap.get(`${d}|lunch`) ?? fallbackRow(d, 'lunch');
    const din = countMap.get(`${d}|dinner`) ?? fallbackRow(d, 'dinner');
    if (l.closed) closedKeys.add(`${d}|lunch`);
    if (din.closed) closedKeys.add(`${d}|dinner`);

    chartDays.push({
      date: d,
      lunchAbsent: l.closed ? 0 : l.absent,
      dinnerAbsent: din.closed ? 0 : din.absent,
      closedLunch: l.closed,
      closedDinner: din.closed,
    });

    const wd = weekdayIndex(d);
    if (!l.closed && l.total > 0) {
      weekdayTotals[wd].sum += l.absent;
      weekdayTotals[wd].count += 1;
    }
    if (!din.closed && din.total > 0) {
      weekdayTotals[wd].sum += din.absent;
      weekdayTotals[wd].count += 1;
    }
  }

  const weekdayAverages = weekdayTotals.map((entry, idx) => ({
    weekday: idx,
    avgAbsent: entry.count > 0 ? Math.round((entry.sum / entry.count) * 10) / 10 : 0,
  }));

  const studentAbsenceCount = new Map<number, { id: number; name: string; room: string; meals: number }>();
  for (const a of rangeAbsences) {
    if (closedKeys.has(`${a.meal_date}|${a.meal}`)) continue;
    const s = a.students;
    if (s.left_date !== null && a.meal_date >= s.left_date) continue;
    if (a.meal_date < s.join_date) continue;

    const cur = studentAbsenceCount.get(s.id) ?? {
      id: s.id,
      name: s.name,
      room: s.room,
      meals: 0,
    };
    cur.meals += 1;
    studentAbsenceCount.set(s.id, cur);
  }

  const topAbsentStudents = Array.from(studentAbsenceCount.values())
    .sort((a, b) => b.meals - a.meals || a.id - b.id)
    .slice(0, 5);

  const hasData = chartDays.some((c) => c.lunchAbsent > 0 || c.dinnerAbsent > 0) || dayLunch.total > 0;

  let collected = 0;
  let pending = 0;
  let dueSoonCount = 0;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data: feeRows } = await sb
      .from('students')
      .select('monthly_fee, fees_paid, fee_due_date')
      .is('left_date', null);
    for (const r of feeRows ?? []) {
      collected += r.fees_paid ?? 0;
      const pend = Math.max(0, (r.monthly_fee ?? 0) - (r.fees_paid ?? 0));
      pending += pend;
      if (pend > 0 && r.fee_due_date && diffDays(today, r.fee_due_date) <= 2) {
        dueSoonCount++;
      }
    }
  } else {
    for (const s of getDemoDb().students) {
      if (s.left_date !== null) continue;
      collected += s.fees_paid;
      const pend = Math.max(0, s.monthly_fee - s.fees_paid);
      pending += pend;
      if (pend > 0 && s.fee_due_date && diffDays(today, s.fee_due_date) <= 2) {
        dueSoonCount++;
      }
    }
  }

  return {
    today,
    selectedDate,
    tomorrow,
    daysRange,
    lunchDeadline,
    dinnerDeadline,
    lunchOpen: isMealOpenNow(selectedDate, 'lunch', lunchDeadline, dinnerDeadline),
    dinnerOpen: isMealOpenNow(selectedDate, 'dinner', lunchDeadline, dinnerDeadline),
    dayLunch,
    dayDinner,
    lunchAbsentees,
    dinnerAbsentees,
    tomorrowLunch,
    tomorrowDinner,
    chartDays,
    weekdayAverages,
    topAbsentStudents,
    feeSummary: { collected, pending, dueSoonCount },
    hasData,
  };
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function generateDayCsv(date: string): Promise<string> {
  const grid = await getMarkGridData(date);
  const lunchAbs = new Set(grid.lunchAbsentIds);
  const dinnerAbs = new Set(grid.dinnerAbsentIds);

  const header = ['ID', 'Name', 'Room', 'Lunch', 'Dinner'].join(',');
  const lines = grid.students.map((s) =>
    [
      escapeCsvCell(s.id),
      escapeCsvCell(s.name),
      escapeCsvCell(s.room),
      escapeCsvCell(lunchAbs.has(s.id) ? 'Absent' : 'Present'),
      escapeCsvCell(dinnerAbs.has(s.id) ? 'Absent' : 'Present'),
    ].join(',')
  );

  return '\uFEFF' + [header, ...lines].join('\n');
}

export async function generateMonthlyCsv(yearMonth: string): Promise<string> {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const firstDay = `${yStr}-${mStr}-01`;
  const lastDate = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lastDay = `${yStr}-${mStr}-${String(lastDate).padStart(2, '0')}`;
  const today = istToday();
  const effectiveEnd = lastDay < today ? lastDay : today;

  let students: {
    id: number;
    name: string;
    room: string;
    join_date: string;
    left_date: string | null;
    monthly_fee: number;
    fees_paid: number;
    fee_due_date: string | null;
  }[] = [];
  let absences: { student_id: number; meal_date: string; meal: Meal }[] = [];
  let closures: { meal_date: string; meal: Meal }[] = [];

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [studRes, absRes, closRes] = await Promise.all([
      sb
        .from('students')
        .select('id, name, room, join_date, left_date, monthly_fee, fees_paid, fee_due_date')
        .lte('join_date', lastDay)
        .order('id', { ascending: true }),
      sb
        .from('absences')
        .select('student_id, meal_date, meal')
        .gte('meal_date', firstDay)
        .lte('meal_date', effectiveEnd),
      sb
        .from('closures')
        .select('meal_date, meal')
        .gte('meal_date', firstDay)
        .lte('meal_date', effectiveEnd),
    ]);
    students = (studRes.data ?? []) as typeof students;
    absences = (absRes.data ?? []) as typeof absences;
    closures = (closRes.data ?? []) as typeof closures;
  } else {
    const db = getDemoDb();
    students = db.students
      .filter((s) => s.join_date <= lastDay)
      .sort((a, b) => a.id - b.id);
    absences = db.absences.filter(
      (a) => a.meal_date >= firstDay && a.meal_date <= effectiveEnd
    );
    closures = db.closures.filter(
      (c) => c.meal_date >= firstDay && c.meal_date <= effectiveEnd
    );
  }

  const closureSet = new Set(closures.map((c) => `${c.meal_date}|${c.meal}`));
  const absByStudent = new Map<number, number>();
  for (const a of absences) {
    if (closureSet.has(`${a.meal_date}|${a.meal}`)) continue;
    absByStudent.set(a.student_id, (absByStudent.get(a.student_id) ?? 0) + 1);
  }

  const header = [
    'ID',
    'Name',
    'Room',
    'Join Date',
    'Status',
    'Present Meals',
    'Absent Meals',
    'Monthly Fee',
    'Fees Paid',
    'Fees Pending',
    'Fee Due Date',
  ].join(',');

  const lines = students.map((s) => {
    let totalMeals = 0;
    const start = s.join_date > firstDay ? s.join_date : firstDay;
    const end = s.left_date && s.left_date < effectiveEnd ? s.left_date : effectiveEnd;
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (s.left_date && d >= s.left_date) break;
      if (!closureSet.has(`${d}|lunch`)) totalMeals++;
      if (!closureSet.has(`${d}|dinner`)) totalMeals++;
    }
    const absent = absByStudent.get(s.id) ?? 0;
    const present = Math.max(0, totalMeals - absent);
    const pending = Math.max(0, s.monthly_fee - s.fees_paid);

    return [
      escapeCsvCell(s.id),
      escapeCsvCell(s.name),
      escapeCsvCell(s.room),
      escapeCsvCell(s.join_date),
      escapeCsvCell(s.left_date ? `Left (${s.left_date})` : 'Active'),
      escapeCsvCell(present),
      escapeCsvCell(absent),
      escapeCsvCell(s.monthly_fee),
      escapeCsvCell(s.fees_paid),
      escapeCsvCell(pending),
      escapeCsvCell(s.fee_due_date ?? ''),
    ].join(',');
  });

  return '\uFEFF' + [header, ...lines].join('\n');
}

export async function generateMembersFeesCsv(): Promise<string> {
  let students: {
    id: number;
    name: string;
    room: string;
    join_date: string;
    left_date: string | null;
    is_admin: boolean;
    monthly_fee: number;
    fees_paid: number;
    fee_due_date: string | null;
  }[] = [];

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('students')
      .select('id, name, room, join_date, left_date, is_admin, monthly_fee, fees_paid, fee_due_date')
      .order('id', { ascending: true });
    students = (data ?? []) as typeof students;
  } else {
    students = [...getDemoDb().students].sort((a, b) => a.id - b.id);
  }

  const header = [
    'ID',
    'Name',
    'Room',
    'Status',
    'Join Date',
    'Left Date',
    'Admin',
    'Monthly Fee',
    'Fees Paid',
    'Fees Pending',
    'Fee Due Date',
  ].join(',');

  const lines = students.map((s) =>
    [
      escapeCsvCell(s.id),
      escapeCsvCell(s.name),
      escapeCsvCell(s.room),
      escapeCsvCell(s.left_date ? 'Left' : 'Active'),
      escapeCsvCell(s.join_date),
      escapeCsvCell(s.left_date ?? ''),
      escapeCsvCell(s.is_admin ? 'Yes' : 'No'),
      escapeCsvCell(s.monthly_fee),
      escapeCsvCell(s.fees_paid),
      escapeCsvCell(Math.max(0, s.monthly_fee - s.fees_paid)),
      escapeCsvCell(s.fee_due_date ?? ''),
    ].join(',')
  );

  return '\uFEFF' + [header, ...lines].join('\n');
}

export async function generateLocalBackupJson(): Promise<string> {
  const exportedAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [studRes, absRes, menuRes, closRes, noticeRes] = await Promise.all([
      sb
        .from('students')
        .select('id, name, room, lang, join_date, left_date, is_admin, monthly_fee, fees_paid, fee_due_date, created_at')
        .order('id', { ascending: true }),
      sb.from('absences').select('*'),
      sb.from('menus').select('*'),
      sb.from('closures').select('*'),
      sb.from('notices').select('*').order('id', { ascending: false }).limit(100),
    ]);
    return JSON.stringify(
      {
        exportedAt,
        students: studRes.data ?? [],
        absences: absRes.data ?? [],
        menus: menuRes.data ?? [],
        closures: closRes.data ?? [],
        notices: noticeRes.data ?? [],
      },
      null,
      2
    );
  }

  const db = getDemoDb();
  return JSON.stringify(
    {
      exportedAt,
      students: db.students.map((s) => ({
        id: s.id,
        name: s.name,
        room: s.room,
        lang: s.lang,
        join_date: s.join_date,
        left_date: s.left_date,
        is_admin: s.is_admin,
        monthly_fee: s.monthly_fee,
        fees_paid: s.fees_paid,
        fee_due_date: s.fee_due_date,
        created_at: s.created_at,
      })),
      absences: db.absences,
      menus: db.menus,
      closures: db.closures,
      notices: db.notices,
    },
    null,
    2
  );
}
