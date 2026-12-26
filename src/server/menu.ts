import 'server-only';
import bcrypt from 'bcryptjs';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb, saveDemoDb } from './demo-store';
import { setAdminCookie } from './session';
import type { Meal } from './types';

const BCRYPT_COST = 12;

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

export async function getMenuAndClosures(date: string): Promise<{
  lunch: string;
  dinner: string;
  lunchClosed: boolean;
  dinnerClosed: boolean;
}> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [menusRes, closRes] = await Promise.all([
      sb.from('menus').select('meal, items').eq('meal_date', date),
      sb.from('closures').select('meal').eq('meal_date', date),
    ]);
    let lunch = '';
    let dinner = '';
    for (const row of menusRes.data ?? []) {
      if (row.meal === 'lunch') lunch = row.items;
      if (row.meal === 'dinner') dinner = row.items;
    }
    const closedMeals = new Set((closRes.data ?? []).map((c) => c.meal));
    return {
      lunch,
      dinner,
      lunchClosed: closedMeals.has('lunch'),
      dinnerClosed: closedMeals.has('dinner'),
    };
  }

  const db = getDemoDb();
  const lunch = db.menus.find((m) => m.meal_date === date && m.meal === 'lunch')?.items ?? '';
  const dinner = db.menus.find((m) => m.meal_date === date && m.meal === 'dinner')?.items ?? '';
  const lunchClosed = db.closures.some((c) => c.meal_date === date && c.meal === 'lunch');
  const dinnerClosed = db.closures.some((c) => c.meal_date === date && c.meal === 'dinner');
  return { lunch, dinner, lunchClosed, dinnerClosed };
}

export async function saveMenu(
  date: string,
  lunch: string,
  dinner: string,
  notify: boolean
): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    await sb.from('menus').upsert(
      [
        { meal_date: date, meal: 'lunch', items: lunch },
        { meal_date: date, meal: 'dinner', items: dinner },
      ],
      { onConflict: 'meal_date,meal' }
    );
    if (notify) {
      await sb.from('notices').insert({
        kind: 'menu',
        payload: { date, lunch, dinner },
      });
    }
  } else {
    const db = getDemoDb();
    for (const [meal, items] of [
      ['lunch', lunch],
      ['dinner', dinner],
    ] as [Meal, string][]) {
      const existing = db.menus.find((m) => m.meal_date === date && m.meal === meal);
      if (existing) existing.items = items;
      else db.menus.push({ meal_date: date, meal, items });
    }
    if (notify) {
      db.notices.push({
        id: db.nextNoticeId++,
        kind: 'menu',
        payload: { date, lunch, dinner },
        created_at: new Date().toISOString(),
      });
    }
    saveDemoDb();
  }

  await writeAudit('save_menu', { date, notify });
}

export async function toggleClosure(
  date: string,
  meal: Meal,
  closed: boolean
): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    if (closed) {
      await sb
        .from('closures')
        .upsert({ meal_date: date, meal }, { onConflict: 'meal_date,meal' });
      await sb.from('notices').insert({
        kind: 'closed',
        payload: { date, meal },
      });
    } else {
      await sb.from('closures').delete().eq('meal_date', date).eq('meal', meal);
    }
  } else {
    const db = getDemoDb();
    if (closed) {
      if (!db.closures.some((c) => c.meal_date === date && c.meal === meal)) {
        db.closures.push({ meal_date: date, meal });
      }
      db.notices.push({
        id: db.nextNoticeId++,
        kind: 'closed',
        payload: { date, meal },
        created_at: new Date().toISOString(),
      });
    } else {
      db.closures = db.closures.filter((c) => !(c.meal_date === date && c.meal === meal));
    }
    saveDemoDb();
  }

  await writeAudit('toggle_closure', { date, meal, closed });
}

export async function getAdminSettings(): Promise<{
  lunchDeadline: string;
  dinnerDeadline: string;
}> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('settings')
      .select('lunch_deadline, dinner_deadline')
      .eq('id', true)
      .single();
    return {
      lunchDeadline: (data?.lunch_deadline ?? '10:30:00').slice(0, 5),
      dinnerDeadline: (data?.dinner_deadline ?? '17:30:00').slice(0, 5),
    };
  }
  const db = getDemoDb();
  return {
    lunchDeadline: db.settings.lunch_deadline.slice(0, 5),
    dinnerDeadline: db.settings.dinner_deadline.slice(0, 5),
  };
}

export async function updateDeadlines(
  lunchDeadline: string,
  dinnerDeadline: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { error } = await sb
      .from('settings')
      .update({
        lunch_deadline: lunchDeadline,
        dinner_deadline: dinnerDeadline,
      })
      .eq('id', true);
    if (error) throw new Error(error.message);
  } else {
    const db = getDemoDb();
    db.settings.lunch_deadline = `${lunchDeadline}:00`;
    db.settings.dinner_deadline = `${dinnerDeadline}:00`;
    saveDemoDb();
  }

  await writeAudit('update_deadlines', { lunchDeadline, dinnerDeadline });
}

export async function changeAdminPassword(
  currentStudentId: number,
  newPassword: string
): Promise<void> {
  const hash = await bcrypt.hash(newPassword, BCRYPT_COST);
  let nextVersion = 2;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('settings')
      .select('admin_session_version')
      .eq('id', true)
      .single();
    nextVersion = (data?.admin_session_version ?? 1) + 1;
    const { error } = await sb
      .from('settings')
      .update({
        admin_password_hash: hash,
        admin_session_version: nextVersion,
      })
      .eq('id', true);
    if (error) throw new Error(error.message);
  } else {
    const db = getDemoDb();
    nextVersion = db.settings.admin_session_version + 1;
    db.settings.admin_password_hash = hash;
    db.settings.admin_session_version = nextVersion;
    saveDemoDb();
  }

  await setAdminCookie(currentStudentId, nextVersion);
  await writeAudit('change_admin_password', { byStudentId: currentStudentId });
}
