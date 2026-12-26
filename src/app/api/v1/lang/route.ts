import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { langSchema } from '@/lib/schemas';
import { getSupabase, isSupabaseConfigured } from '@/server/db';
import { getDemoDb, saveDemoDb } from '@/server/demo-store';
import { LANG_COOKIE, getStudentSession } from '@/server/session';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = langSchema.safeParse(body?.lang);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid language' }, { status: 400 });
    }

    const lang = parsed.data;
    const store = await cookies();
    store.set(LANG_COOKIE, lang, {
      httpOnly: false,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    const student = await getStudentSession();
    if (student) {
      if (isSupabaseConfigured()) {
        const sb = getSupabase();
        await sb.from('students').update({ lang }).eq('id', student.id);
      } else {
        const db = getDemoDb();
        const row = db.students.find((s) => s.id === student.id);
        if (row) {
          row.lang = lang;
          saveDemoDb();
        }
      }
    }

    return NextResponse.json({ ok: true, lang });
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
}
