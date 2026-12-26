import 'server-only';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb, saveDemoDb } from './demo-store';
import {
  LANG_COOKIE,
  clearAdminCookie,
  clearStudentCookie,
  setAdminCookie,
  setStudentCookie,
} from './session';
import type { StudentRow } from './types';

const LOCK_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const BCRYPT_COST = 12;

export async function isLockedOut(key: string): Promise<boolean> {
  const cutoff = new Date(Date.now() - LOCK_WINDOW_MS).toISOString();

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { count, error } = await sb
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('key', key)
      .gte('at', cutoff);
    if (error) return false;
    return (count ?? 0) >= MAX_ATTEMPTS;
  }

  const db = getDemoDb();
  const recent = db.loginAttempts.filter((a) => a.key === key && a.at >= cutoff);
  return recent.length >= MAX_ATTEMPTS;
}

export async function recordFailedAttempt(key: string): Promise<void> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    await sb.from('login_attempts').insert({ key, at: nowIso });
    return;
  }

  const db = getDemoDb();
  db.loginAttempts.push({ key, at: nowIso });
  saveDemoDb();
}

export async function clearAttempts(key: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    await sb.from('login_attempts').delete().eq('key', key);
    return;
  }

  const db = getDemoDb();
  db.loginAttempts = db.loginAttempts.filter((a) => a.key !== key);
  saveDemoDb();
}

export type LoginResult =
  | { ok: true; mustChangePin: boolean }
  | { ok: false; reason: 'LOCKED' | 'INVALID' | 'NOT_INITIALIZED' };

export async function loginStudent(id: number, pin: string): Promise<LoginResult> {
  if (!isSupabaseConfigured()) {
    const db = getDemoDb();
    if (!db.initialized) {
      return { ok: false, reason: 'NOT_INITIALIZED' };
    }
  }

  const key = `student:${id}`;
  if (await isLockedOut(key)) {
    return { ok: false, reason: 'LOCKED' };
  }

  let student: StudentRow | null = null;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data } = await sb
      .from('students')
      .select('*')
      .eq('id', id)
      .is('left_date', null)
      .maybeSingle();
    student = (data as StudentRow | null) ?? null;
  } else {
    const db = getDemoDb();
    student = db.students.find((s) => s.id === id && s.left_date === null) ?? null;
  }

  if (!student || !student.pin_hash) {
    await recordFailedAttempt(key);
    return { ok: false, reason: 'INVALID' };
  }

  const match = await bcrypt.compare(pin, student.pin_hash);
  if (!match) {
    await recordFailedAttempt(key);
    return { ok: false, reason: 'INVALID' };
  }

  await clearAttempts(key);
  await setStudentCookie(student.id, student.session_version);

  const store = await cookies();
  store.set(LANG_COOKIE, student.lang, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });

  return { ok: true, mustChangePin: student.must_change_pin };
}

export async function changeStudentPin(
  student: StudentRow,
  newPin: string,
  currentPin?: string
): Promise<{ ok: true } | { ok: false; reason: 'WRONG_CURRENT' }> {
  if (!student.must_change_pin) {
    if (!currentPin) return { ok: false, reason: 'WRONG_CURRENT' };
    const match = await bcrypt.compare(currentPin, student.pin_hash);
    if (!match) return { ok: false, reason: 'WRONG_CURRENT' };
  }

  const newHash = await bcrypt.hash(newPin, BCRYPT_COST);
  const nextVersion = student.session_version + 1;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { error } = await sb
      .from('students')
      .update({
        pin_hash: newHash,
        must_change_pin: false,
        session_version: nextVersion,
      })
      .eq('id', student.id);
    if (error) throw new Error(error.message);
  } else {
    const db = getDemoDb();
    const row = db.students.find((s) => s.id === student.id);
    if (row) {
      row.pin_hash = newHash;
      row.must_change_pin = false;
      row.session_version = nextVersion;
      saveDemoDb();
    }
  }

  await setStudentCookie(student.id, nextVersion);
  return { ok: true };
}

export async function logoutStudent(): Promise<void> {
  await clearStudentCookie();
}

export async function loginAdmin(
  studentId: number,
  password: string
): Promise<{ ok: true } | { ok: false; reason: 'LOCKED' | 'INVALID' | 'NOT_ADMIN' | 'NEEDS_2FA' }> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data: st } = await sb
      .from('students')
      .select('is_admin')
      .eq('id', studentId)
      .is('left_date', null)
      .maybeSingle();
    if (!st?.is_admin) {
      return { ok: false, reason: 'NOT_ADMIN' };
    }
  } else {
    const db = getDemoDb();
    const st = db.students.find((s) => s.id === studentId && s.left_date === null);
    if (!st?.is_admin) {
      return { ok: false, reason: 'NOT_ADMIN' };
    }
  }

  const key = `admin:${studentId}`;
  if (await isLockedOut(key)) {
    return { ok: false, reason: 'LOCKED' };
  }

  let hash = '';
  let adminVersion = 1;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('settings')
      .select('admin_password_hash, admin_session_version')
      .eq('id', true)
      .maybeSingle();
    if (error || !data) {
      await recordFailedAttempt(key);
      return { ok: false, reason: 'INVALID' };
    }
    hash = data.admin_password_hash;
    adminVersion = data.admin_session_version;
  } else {
    const db = getDemoDb();
    hash = db.settings.admin_password_hash;
    adminVersion = db.settings.admin_session_version;
  }

  if (!hash) {
    await recordFailedAttempt(key);
    return { ok: false, reason: 'INVALID' };
  }

  const match = await bcrypt.compare(password, hash);
  if (!match) {
    await recordFailedAttempt(key);
    return { ok: false, reason: 'INVALID' };
  }

  await clearAttempts(key);

  if (process.env.ADMIN_2FA_ENABLED === 'true') {
    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = await bcrypt.hash(code, 10);
    const secret = new TextEncoder().encode(
      process.env.SESSION_SECRET?.trim() || 'dev-2fa-fallback-secret'
    );
    const challengeToken = await new SignJWT({
      sid: studentId,
      av: adminVersion,
      ch: codeHash,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('5m')
      .sign(secret);

    const store = await cookies();
    store.set('mess_admin_2fa', challengeToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 300,
    });

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const adminEmail = process.env.ADMIN_EMAIL?.trim();
    if (resendKey && adminEmail) {
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: 'Dhyanwardhini Mess <onboarding@resend.dev>',
            to: [adminEmail],
            subject: 'Admin 2FA Verification Code',
            text: `Your Dhyanwardhini Mess admin verification code is: ${code} (expires in 5 minutes).`,
          }),
        });
      } catch {
        // Ignore email transport error
      }
    }
    return { ok: false, reason: 'NEEDS_2FA' };
  }

  await setAdminCookie(studentId, adminVersion);
  return { ok: true };
}

export async function verifyAdmin2faCode(
  studentId: number,
  code: string
): Promise<boolean> {
  const store = await cookies();
  const token = store.get('mess_admin_2fa')?.value;
  if (!token) return false;

  try {
    const secret = new TextEncoder().encode(
      process.env.SESSION_SECRET?.trim() || 'dev-2fa-fallback-secret'
    );
    const { payload } = await jwtVerify(token, secret);
    if (
      payload.sid !== studentId ||
      typeof payload.av !== 'number' ||
      typeof payload.ch !== 'string'
    ) {
      return false;
    }
    const ok = await bcrypt.compare(code.trim(), payload.ch);
    if (!ok) return false;

    store.delete('mess_admin_2fa');
    await setAdminCookie(studentId, payload.av);
    return true;
  } catch {
    return false;
  }
}

export async function leaveAdmin(): Promise<void> {
  await clearAdminCookie();
}

export async function initializeDemoModeCredentials(
  studentPin: string,
  adminPassword: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    throw new Error('Cannot initialize demo credentials when Supabase is configured');
  }
  const db = getDemoDb();
  if (db.initialized) {
    throw new Error('Demo already initialized');
  }
  const pinHash = await bcrypt.hash(studentPin, 10);
  const adminHash = await bcrypt.hash(adminPassword, 10);
  for (const s of db.students) {
    if (s.id === 0) continue;
    s.pin_hash = pinHash;
  }
  db.settings.admin_password_hash = adminHash;
  db.initialized = true;
  saveDemoDb();
}
