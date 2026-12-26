import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignJWT, jwtVerify } from 'jose';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb } from './demo-store';
import type { StudentRow } from './types';

export const STUDENT_COOKIE = 'mess_student';
export const ADMIN_COOKIE = 'mess_admin';
export const LANG_COOKIE = 'lang';

const STUDENT_TTL_SEC = 60 * 60 * 24 * 90; // 90 days
const ADMIN_TTL_SEC = 60 * 60 * 2; // 2 hours

declare global {
  var __ephemeralSessionSecret: Uint8Array | undefined;
}

function getSecretKey(): Uint8Array {
  const raw = process.env.SESSION_SECRET?.trim();
  if (raw && raw.length >= 16) {
    return new TextEncoder().encode(raw);
  }
  if (!globalThis.__ephemeralSessionSecret) {
    const seed =
      process.env.VERCEL_PROJECT_ID ||
      'dhyanwardhini-demo-session-fallback';
    globalThis.__ephemeralSessionSecret = crypto
      .createHash('sha256')
      .update(seed)
      .digest();
  }
  return globalThis.__ephemeralSessionSecret;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export async function signStudentToken(studentId: number, sessionVersion: number): Promise<string> {
  return new SignJWT({ sid: studentId, sv: sessionVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${STUDENT_TTL_SEC}s`)
    .sign(getSecretKey());
}

export async function signAdminToken(studentId: number, adminVersion: number): Promise<string> {
  return new SignJWT({ sid: studentId, av: adminVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_TTL_SEC}s`)
    .sign(getSecretKey());
}

export async function verifyStudentToken(token: string): Promise<{ sid: number; sv: number } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.sid === 'number' && typeof payload.sv === 'number') {
      return { sid: payload.sid, sv: payload.sv };
    }
    return null;
  } catch {
    return null;
  }
}

export async function verifyAdminToken(token: string): Promise<{ sid: number; av: number } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.sid === 'number' && typeof payload.av === 'number') {
      return { sid: payload.sid, av: payload.av };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setStudentCookie(studentId: number, sessionVersion: number): Promise<void> {
  const token = await signStudentToken(studentId, sessionVersion);
  const store = await cookies();
  store.set(STUDENT_COOKIE, token, cookieOptions(STUDENT_TTL_SEC));
}

export async function setAdminCookie(studentId: number, adminVersion: number): Promise<void> {
  const token = await signAdminToken(studentId, adminVersion);
  const store = await cookies();
  store.set(ADMIN_COOKIE, token, cookieOptions(ADMIN_TTL_SEC));
}

export async function clearStudentCookie(): Promise<void> {
  const store = await cookies();
  store.delete(STUDENT_COOKIE);
  store.delete(ADMIN_COOKIE);
}

export async function clearAdminCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export async function getStudentSession(): Promise<StudentRow | null> {
  const store = await cookies();
  const token = store.get(STUDENT_COOKIE)?.value;
  if (!token) return null;

  const parsed = await verifyStudentToken(token);
  if (!parsed) return null;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('students')
      .select('*')
      .eq('id', parsed.sid)
      .is('left_date', null)
      .maybeSingle();

    if (error || !data) return null;
    const student = data as StudentRow;
    if (student.session_version !== parsed.sv) return null;
    return student;
  }

  const db = getDemoDb();
  const student = db.students.find((s) => s.id === parsed.sid && s.left_date === null);
  if (!student || student.session_version !== parsed.sv) return null;
  return student;
}

export async function requireStudent(options?: { allowMustChangePin?: boolean }): Promise<StudentRow> {
  const student = await getStudentSession();
  if (!student) {
    redirect('/login');
  }
  if (student.must_change_pin && !options?.allowMustChangePin) {
    redirect('/change-pin');
  }
  return student;
}

export async function requireStudentApi(): Promise<StudentRow> {
  const student = await getStudentSession();
  if (!student) {
    throw new Error('UNAUTHORIZED');
  }
  if (student.must_change_pin) {
    throw new Error('MUST_CHANGE_PIN');
  }
  return student;
}

export async function getAdminSession(): Promise<{ student: StudentRow; adminVersion: number } | null> {
  const student = await getStudentSession();
  if (!student || student.must_change_pin || !student.is_admin) return null;

  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (!token) return null;

  const parsed = await verifyAdminToken(token);
  if (!parsed || parsed.sid !== student.id) return null;

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('settings')
      .select('admin_session_version')
      .eq('id', true)
      .maybeSingle();
    if (error || !data) return null;
    if (data.admin_session_version !== parsed.av) return null;
    return { student, adminVersion: parsed.av };
  }

  const db = getDemoDb();
  if (db.settings.admin_session_version !== parsed.av) return null;
  return { student, adminVersion: parsed.av };
}

export async function requireAdmin(): Promise<{ student: StudentRow; adminVersion: number }> {
  const session = await getAdminSession();
  if (!session) {
    redirect('/settings');
  }
  return session;
}

export async function requireAdminApi(): Promise<{ student: StudentRow; adminVersion: number }> {
  const session = await getAdminSession();
  if (!session) {
    throw new Error('FORBIDDEN');
  }
  return session;
}
