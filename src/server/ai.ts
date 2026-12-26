import 'server-only';
import { addDays, istToday } from '@/lib/dates';
import type { Lang } from '@/lib/i18n';
import { MESS_CONFIG } from '@/lib/mess-config';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb } from './demo-store';
import type { Meal } from './types';

interface SafeStudent {
  id: number;
  name: string;
  room: string;
  join_date: string;
  left_date: string | null;
  monthly_fee: number;
  fees_paid: number;
  fee_due_date: string | null;
}

interface SafeAbsence {
  student_id: number;
  meal_date: string;
  meal: Meal;
  marked_by: 'student' | 'admin';
}

const BLOCKED_RE =
  /\b(delete|drop|truncate|alter|update|insert|remove all|wipe|destroy|password|pin_hash|secret|token|service_role)\b/i;

const MONTHS: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

function parseDateFromQuery(q: string, today: string): string | null {
  const low = q.toLowerCase();
  if (low.includes('tomorrow') || low.includes('उद्या') || low.includes('कल')) {
    return addDays(today, 1);
  }
  if (low.includes('yesterday') || low.includes('काल')) {
    return addDays(today, -1);
  }
  if (low.includes('today') || low.includes('आज')) {
    return today;
  }

  const iso = q.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];

  const dmy = q.match(/\b(\d{1,2})\s+([a-z]{3,9})\s+(\d{4})\b/i);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const mon = MONTHS[dmy[2].toLowerCase()];
    if (mon) return `${dmy[3]}-${mon}-${day}`;
  }

  const mdy = q.match(/\b([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (mdy) {
    const mon = MONTHS[mdy[1].toLowerCase()];
    const day = mdy[2].padStart(2, '0');
    if (mon) return `${mdy[3]}-${mon}-${day}`;
  }

  return null;
}

async function loadSafeSnapshot(targetDate?: string | null) {
  const today = istToday();
  const recentFrom = addDays(today, -14);

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const datesQuery = targetDate
      ? sb
          .from('absences')
          .select('student_id, meal_date, meal, marked_by')
          .or(`meal_date.gte.${recentFrom},meal_date.eq.${targetDate}`)
      : sb
          .from('absences')
          .select('student_id, meal_date, meal, marked_by')
          .gte('meal_date', recentFrom);

    const [studRes, absRes, closRes] = await Promise.all([
      sb
        .from('students')
        .select('id, name, room, join_date, left_date, monthly_fee, fees_paid, fee_due_date')
        .order('id', { ascending: true }),
      datesQuery,
      sb.from('closures').select('meal_date, meal').gte('meal_date', recentFrom),
    ]);

    return {
      today,
      students: (studRes.data ?? []) as SafeStudent[],
      absences: (absRes.data ?? []) as SafeAbsence[],
      closures: (closRes.data ?? []) as { meal_date: string; meal: Meal }[],
    };
  }

  const db = getDemoDb();
  return {
    today,
    students: db.students.map((s) => ({
      id: s.id,
      name: s.name,
      room: s.room,
      join_date: s.join_date,
      left_date: s.left_date,
      monthly_fee: s.monthly_fee,
      fees_paid: s.fees_paid,
      fee_due_date: s.fee_due_date,
    })),
    absences: db.absences.filter(
      (a) => a.meal_date >= recentFrom || (targetDate && a.meal_date === targetDate)
    ),
    closures: db.closures.filter((c) => c.meal_date >= recentFrom),
  };
}

function deterministicAnswer(
  question: string,
  lang: Lang,
  data: Awaited<ReturnType<typeof loadSafeSnapshot>>
): string {
  const q = question.trim();
  const low = q.toLowerCase();
  const active = data.students.filter((s) => s.left_date === null);
  const useDevanagari = /[\u0900-\u097F]/.test(q) || lang === 'hi' || lang === 'mr';
  const isMr = lang === 'mr';

  // 1. Check fee / paishe / money query
  if (
    /\b(fee|fees|paishe|paise|paisa|money|pending|overdue|due|dues|payment)\b/i.test(low) ||
    low.includes('शुल्क') ||
    low.includes('बाकी') ||
    low.includes('पैसे')
  ) {
    const pendingList = active
      .map((s) => ({ ...s, pending: Math.max(0, s.monthly_fee - s.fees_paid) }))
      .filter((s) => s.pending > 0);
    const totalPending = pendingList.reduce((acc, s) => acc + s.pending, 0);
    const totalCollected = active.reduce((acc, s) => acc + s.fees_paid, 0);

    if (pendingList.length === 0) {
      return isMr
        ? `सर्व ${active.length} विद्यार्थ्यांचे शुल्क पूर्ण भरलेले आहे (एकूण जमा: ₹${totalCollected.toLocaleString('en-IN')}).`
        : useDevanagari
        ? `सभी ${active.length} छात्रों का शुल्क जमा है (कुल जमा: ₹${totalCollected.toLocaleString('en-IN')})।`
        : `All ${active.length} active students have paid in full (Total collected: ₹${totalCollected.toLocaleString('en-IN')}).`;
    }

    const topLines = pendingList
      .slice(0, 12)
      .map(
        (s) =>
          `• ID ${s.id} ${s.name} (${s.room || '—'}): ₹${s.pending}${
            s.fee_due_date ? ` · Due ${s.fee_due_date}` : ''
          }`
      )
      .join('\n');
    const more =
      pendingList.length > 12 ? `\n...and ${pendingList.length - 12} more.` : '';

    if (isMr) {
      return `एकूण बाकी शुल्क: ₹${totalPending.toLocaleString('en-IN')} (${pendingList.length} विद्यार्थी), जमा: ₹${totalCollected.toLocaleString('en-IN')}\n${topLines}${more}`;
    }
    if (useDevanagari) {
      return `कुल बकाया शुल्क: ₹${totalPending.toLocaleString('en-IN')} (${pendingList.length} छात्र), जमा: ₹${totalCollected.toLocaleString('en-IN')}\n${topLines}${more}`;
    }
    return `Pending fees: ₹${totalPending.toLocaleString('en-IN')} across ${pendingList.length} students (Collected: ₹${totalCollected.toLocaleString('en-IN')}):\n${topLines}${more}`;
  }

  // 2. Check specific student + optional date
  const targetDate = parseDateFromQuery(q, data.today) ?? data.today;
  const idMatch = q.match(/\bid\s*#?(\d+)\b/i) ?? q.match(/\b(\d{1,4})\b/);
  let matchedStudent: SafeStudent | undefined;

  if (idMatch && !parseDateFromQuery(idMatch[0], data.today)) {
    const candidateId = Number(idMatch[1]);
    matchedStudent = data.students.find((s) => s.id === candidateId);
  }
  if (!matchedStudent) {
    matchedStudent = data.students.find((s) => {
      const parts = s.name.toLowerCase().split(/\s+/);
      return parts.some((p) => p.length >= 3 && low.includes(p));
    });
  }

  if (matchedStudent) {
    if (targetDate < matchedStudent.join_date) {
      return `${matchedStudent.name} (ID ${matchedStudent.id}) joined on ${matchedStudent.join_date}, after ${targetDate}.`;
    }
    if (matchedStudent.left_date && targetDate >= matchedStudent.left_date) {
      return `${matchedStudent.name} (ID ${matchedStudent.id}) left on ${matchedStudent.left_date}.`;
    }
    const lunchAbs = data.absences.find(
      (a) => a.student_id === matchedStudent!.id && a.meal_date === targetDate && a.meal === 'lunch'
    );
    const dinnerAbs = data.absences.find(
      (a) => a.student_id === matchedStudent!.id && a.meal_date === targetDate && a.meal === 'dinner'
    );

    if (isMr) {
      return `${matchedStudent.name} (ID ${matchedStudent.id}) — ${targetDate}:\n• दुपारचे जेवण: ${
        lunchAbs ? `गैरहजर (${lunchAbs.marked_by})` : 'हजर'
      }\n• रात्रीचे जेवण: ${dinnerAbs ? `गैरहजर (${dinnerAbs.marked_by})` : 'हजर'}`;
    }
    if (useDevanagari) {
      return `${matchedStudent.name} (ID ${matchedStudent.id}) — ${targetDate}:\n• लंच: ${
        lunchAbs ? `अनुपस्थित (${lunchAbs.marked_by})` : 'उपस्थित'
      }\n• डिनर: ${dinnerAbs ? `अनुपस्थित (${dinnerAbs.marked_by})` : 'उपस्थित'}`;
    }
    return `${matchedStudent.name} (ID ${matchedStudent.id}) on ${targetDate}:\n• Lunch: ${
      lunchAbs ? `Absent (marked by ${lunchAbs.marked_by})` : 'Present'
    }\n• Dinner: ${
      dinnerAbs ? `Absent (marked by ${dinnerAbs.marked_by})` : 'Present'
    }`;
  }

  // 3. Summary for targetDate (default today)
  const activeOnDate = data.students.filter(
    (s) => s.join_date <= targetDate && (s.left_date === null || targetDate < s.left_date)
  );
  const activeSet = new Set(activeOnDate.map((s) => s.id));
  const lAbs = data.absences.filter(
    (a) => a.meal_date === targetDate && a.meal === 'lunch' && activeSet.has(a.student_id)
  ).length;
  const dAbs = data.absences.filter(
    (a) => a.meal_date === targetDate && a.meal === 'dinner' && activeSet.has(a.student_id)
  ).length;

  const tomorrow = addDays(data.today, 1);
  const tAbsL = data.absences.filter((a) => a.meal_date === tomorrow && a.meal === 'lunch').length;
  const tAbsD = data.absences.filter((a) => a.meal_date === tomorrow && a.meal === 'dinner').length;

  if (isMr) {
    return `${targetDate} अहवाल (एकूण ${activeOnDate.length} विद्यार्थी):\n• दुपार: ${activeOnDate.length - lAbs} हजर, ${lAbs} गैरहजर\n• रात्री: ${activeOnDate.length - dAbs} हजर, ${dAbs} गैरहजर\n• उद्या (${tomorrow}) अपेक्षित: दुपार ${active.length - tAbsL}, रात्री ${active.length - tAbsD}`;
  }
  if (useDevanagari) {
    return `${targetDate} सारांश (कुल ${activeOnDate.length} छात्र):\n• लंच: ${activeOnDate.length - lAbs} उपस्थित, ${lAbs} अनुपस्थित\n• डिनर: ${activeOnDate.length - dAbs} उपस्थित, ${dAbs} अनुपस्थित\n• कल (${tomorrow}) अपेक्षित: लंच ${active.length - tAbsL}, डिनर ${active.length - tAbsD}`;
  }
  return `Summary for ${targetDate} (${activeOnDate.length} active students):\n• Lunch: ${activeOnDate.length - lAbs} present, ${lAbs} absent\n• Dinner: ${activeOnDate.length - dAbs} present, ${dAbs} absent\n• Tomorrow (${tomorrow}) expected: Lunch ${active.length - tAbsL}, Dinner ${active.length - tAbsD}`;
}

export async function askAdminAi(question: string, lang: Lang): Promise<string> {
  const clean = question.trim().slice(0, 500);
  if (!clean) {
    return 'Ask a question about attendance, pending fees, or student history.';
  }

  if (BLOCKED_RE.test(clean)) {
    return 'Security Guardrail: I am strictly read-only for Admin queries. I cannot delete, modify, or reveal secrets/PINs.';
  }

  const targetDate = parseDateFromQuery(clean, istToday());
  const snapshot = await loadSafeSnapshot(targetDate);
  const fallback = deterministicAnswer(clean, lang, snapshot);

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    return fallback;
  }

  const contextSummary = {
    mess: `${MESS_CONFIG.name} ${MESS_CONFIG.subtitle}`,
    today: snapshot.today,
    selectedUiLang: lang,
    deterministicFact: fallback,
    activeStudentsCount: snapshot.students.filter((s) => s.left_date === null).length,
    pendingFeesStudents: snapshot.students
      .filter((s) => s.left_date === null && s.monthly_fee - s.fees_paid > 0)
      .slice(0, 30)
      .map((s) => ({
        id: s.id,
        name: s.name,
        room: s.room,
        pending: s.monthly_fee - s.fees_paid,
        due: s.fee_due_date,
      })),
  };

  const systemPrompt = `You are a strictly READ-ONLY assistant for the ${MESS_CONFIG.name} ${MESS_CONFIG.subtitle} Admin.
Rules:
- Answer in the same language/script as the admin's question (or selectedUiLang=${lang}: en=English, hi=Hindi, mr=Marathi). Understand Hinglish/Marathish words like "paishe"/"paise" = fees.
- Never invent numbers; rely on the provided JSON facts.
- Never execute or suggest destructive actions, and never reveal secrets or PINs.
- Keep answers concise, clear, and well-structured.`;

  try {
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `${systemPrompt}\n\nData:\n${JSON.stringify(
                      contextSummary
                    )}\n\nAdmin question: ${clean}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    }

    if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `Data:\n${JSON.stringify(contextSummary)}\n\nAdmin question: ${clean}`,
            },
          ],
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    }
  } catch {
    // Fall back to deterministic answer seamlessly
  }

  return fallback;
}
