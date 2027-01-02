import 'server-only';
import { addDays, diffDays, istToday } from '@/lib/dates';
import type { Lang } from '@/lib/i18n';
import { MESS_CONFIG } from '@/lib/mess-config';
import { getSupabase, isSupabaseConfigured } from './db';
import { getDemoDb } from './demo-store';
import type { GuestMealRow, Meal, MenuRow } from './types';

interface SafeStudent {
  id: number;
  name: string;
  room: string;
  phone: string;
  join_date: string;
  left_date: string | null;
  is_admin: boolean;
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
  const tomorrow = addDays(today, 1);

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

    const [studRes, absRes, closRes, menuRes, guestRes] = await Promise.all([
      sb
        .from('students')
        .select('id, name, room, phone, join_date, left_date, is_admin, monthly_fee, fees_paid, fee_due_date')
        .order('id', { ascending: true }),
      datesQuery,
      sb.from('closures').select('meal_date, meal').gte('meal_date', recentFrom),
      sb.from('menus').select('meal_date, meal, items').in('meal_date', [today, tomorrow, targetDate ?? today]),
      sb.from('guest_meals').select('id, student_id, guest_name, meal_date, meal, count, rate, created_at').limit(200),
    ]);

    return {
      today,
      tomorrow,
      students: (studRes.data ?? []) as SafeStudent[],
      absences: (absRes.data ?? []) as SafeAbsence[],
      closures: (closRes.data ?? []) as { meal_date: string; meal: Meal }[],
      menus: (menuRes.data ?? []) as MenuRow[],
      guestMeals: (guestRes.error ? [] : (guestRes.data ?? [])) as GuestMealRow[],
    };
  }

  const db = getDemoDb();
  return {
    today,
    tomorrow,
    students: db.students.map((s) => ({
      id: s.id,
      name: s.name,
      room: s.room,
      phone: s.phone,
      join_date: s.join_date,
      left_date: s.left_date,
      is_admin: s.is_admin,
      monthly_fee: s.monthly_fee,
      fees_paid: s.fees_paid,
      fee_due_date: s.fee_due_date,
    })),
    absences: db.absences.filter(
      (a) => a.meal_date >= recentFrom || (targetDate && a.meal_date === targetDate)
    ),
    closures: db.closures.filter((c) => c.meal_date >= recentFrom),
    menus: db.menus.filter(
      (m) => m.meal_date === today || m.meal_date === tomorrow || (targetDate && m.meal_date === targetDate)
    ),
    guestMeals: db.guestMeals ?? [],
  };
}

function deterministicAnswer(
  question: string,
  lang: Lang,
  data: Awaited<ReturnType<typeof loadSafeSnapshot>>
): { answer: string; matched: boolean } {
  const q = question.trim();
  const low = q.toLowerCase();
  const active = data.students.filter((s) => s.left_date === null);
  const useDevanagari = /[\u0900-\u097F]/.test(q) || lang === 'hi' || lang === 'mr';
  const isMr = lang === 'mr';
  const targetDate = parseDateFromQuery(q, data.today) ?? data.today;

  // 1. Greetings / Help
  if (/^(hi|hello|hey|namaste|namaskar|help|what can you do)\b/i.test(low) || low.includes('नमस्ते') || low.includes('नमस्कार') || low.includes('मदद')) {
    return {
      matched: true,
      answer: isMr
        ? `नमस्कार! मी तुम्हाला याबद्दल माहिती देऊ शकतो:\n• आजचे / उद्याचे हजर-गैरहजर विद्यार्थी\n• बाकी किंवा थकीत फी (पैसे)\n• आजचा मेनू किंवा पाहुण्यांचे जेवण\n• कोणत्याही विद्यार्थ्याचा तपशील (नाव किंवा ID)`
        : useDevanagari
        ? `नमस्ते! मैं आपको यह जानकारी तुरंत दे सकता हूँ:\n• आज / कल की उपस्थिति और अनुपस्थित छात्रों की सूची\n• बकाया या ओवरड्यू फीस (पैसे)\n• आज का मेनू और गेस्ट मील\n• किसी भी छात्र की पूरी जानकारी (नाम या ID)`
        : `Hi! Ask me anything about your mess:\n• Who is absent or present today/tomorrow?\n• Pending or overdue fees (paishe)\n• Today's menu or guest meals\n• Total students / admins count\n• Any student's details by name or ID`,
    };
  }

  // 2. Guest / Extra meals query
  if (/\b(guest|guests|extra meal|extra plate)\b/i.test(low) || low.includes('पाहुण') || low.includes('गेस्ट')) {
    const totalPlates = data.guestMeals.reduce((acc, g) => acc + g.count, 0);
    const totalAmount = data.guestMeals.reduce((acc, g) => acc + g.count * g.rate, 0);
    const lines = data.guestMeals
      .slice(0, 8)
      .map((g) => `• ${g.meal_date} (${g.meal}): ${g.guest_name} for ID ${g.student_id} ×${g.count} = ₹${g.count * g.rate}`)
      .join('\n');
    return {
      matched: true,
      answer:
        data.guestMeals.length === 0
          ? 'No guest or extra meals recorded yet.'
          : `Guest meals: ${totalPlates} plates totaling ₹${totalAmount.toLocaleString('en-IN')}.\n${lines}`,
    };
  }

  // 3. Menu query
  if (/\b(menu|food|khana|meal today|what is cooking|lunch menu|dinner menu)\b/i.test(low) || low.includes('मेनू') || low.includes('जेवण') || low.includes('खाना')) {
    const lunch = data.menus.find((m) => m.meal_date === targetDate && m.meal === 'lunch')?.items || 'Not set';
    const dinner = data.menus.find((m) => m.meal_date === targetDate && m.meal === 'dinner')?.items || 'Not set';
    return {
      matched: true,
      answer: isMr
        ? `${targetDate} मेनू:\n• दुपार: ${lunch}\n• रात्री: ${dinner}`
        : useDevanagari
        ? `${targetDate} मेनू:\n• लंच: ${lunch}\n• डिनर: ${dinner}`
        : `Menu for ${targetDate}:\n• Lunch: ${lunch}\n• Dinner: ${dinner}`,
    };
  }

  // 4. Fee / paishe / overdue query
  if (
    /\b(fee|fees|paishe|paise|paisa|money|pending|overdue|due|dues|payment|collection)\b/i.test(low) ||
    low.includes('शुल्क') ||
    low.includes('बाकी') ||
    low.includes('पैसे') ||
    low.includes('फी')
  ) {
    const onlyOverdue = /\b(overdue|passed|expired|late)\b/i.test(low) || low.includes('थकीत');
    const pendingList = active
      .map((s) => ({
        ...s,
        pending: Math.max(0, s.monthly_fee - s.fees_paid),
        daysLeft: s.fee_due_date ? diffDays(data.today, s.fee_due_date) : null,
      }))
      .filter((s) => s.pending > 0 && (!onlyOverdue || (s.daysLeft !== null && s.daysLeft <= 0)));
    const totalPending = pendingList.reduce((acc, s) => acc + s.pending, 0);
    const totalCollected = active.reduce((acc, s) => acc + s.fees_paid, 0);

    if (pendingList.length === 0) {
      return {
        matched: true,
        answer: isMr
          ? `सर्व ${active.length} विद्यार्थ्यांचे शुल्क पूर्ण भरलेले आहे (एकूण जमा: ₹${totalCollected.toLocaleString('en-IN')}).`
          : useDevanagari
          ? `सभी ${active.length} छात्रों का शुल्क जमा है (कुल जमा: ₹${totalCollected.toLocaleString('en-IN')})।`
          : onlyOverdue
          ? `No overdue fees right now. Total collected: ₹${totalCollected.toLocaleString('en-IN')}.`
          : `All ${active.length} active students have paid in full (Total collected: ₹${totalCollected.toLocaleString('en-IN')}).`,
      };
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

    return {
      matched: true,
      answer: isMr
        ? `एकूण बाकी शुल्क: ₹${totalPending.toLocaleString('en-IN')} (${pendingList.length} विद्यार्थी), जमा: ₹${totalCollected.toLocaleString('en-IN')}\n${topLines}${more}`
        : useDevanagari
        ? `कुल बकाया शुल्क: ₹${totalPending.toLocaleString('en-IN')} (${pendingList.length} छात्र), जमा: ₹${totalCollected.toLocaleString('en-IN')}\n${topLines}${more}`
        : `${onlyOverdue ? 'Overdue' : 'Pending'} fees: ₹${totalPending.toLocaleString('en-IN')} across ${pendingList.length} students (Collected: ₹${totalCollected.toLocaleString('en-IN')}):\n${topLines}${more}`,
    };
  }

  // 5. Count of students / admins
  if (
    /\b(how many|total students|active students|admin|admins|count|strength)\b/i.test(low) ||
    low.includes('किती विद्यार्थी') ||
    low.includes('कितने छात्र') ||
    low.includes('एडमिन') ||
    low.includes('ॲडमिन')
  ) {
    const admins = active.filter((s) => s.is_admin);
    const leftCount = data.students.filter((s) => s.left_date !== null).length;
    const adminNames = admins.map((a) => `#${a.id} ${a.name}`).join(', ');
    return {
      matched: true,
      answer: isMr
        ? `एकूण सक्रिय विद्यार्थी: ${active.length} (माजी: ${leftCount})\nॲडमिन (${admins.length}): ${adminNames}`
        : useDevanagari
        ? `कुल सक्रिय छात्र: ${active.length} (पूर्व: ${leftCount})\nएडमिन (${admins.length}): ${adminNames}`
        : `Active students: ${active.length} (Left/Archived: ${leftCount})\nAdmins (${admins.length}): ${adminNames}`,
    };
  }

  // 6. Most absent / top absentees
  if (/\b(most absent|top absent|frequent|maximum absent)\b/i.test(low) || low.includes('सर्वाधिक गैरहजर') || low.includes('ज्यादा अनुपस्थित')) {
    const counts = new Map<number, number>();
    for (const a of data.absences) {
      counts.set(a.student_id, (counts.get(a.student_id) ?? 0) + 1);
    }
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, n]) => {
        const s = data.students.find((x) => x.id === id);
        return `• ID ${id} ${s?.name ?? 'Unknown'}: ${n} meals absent (last 14 days)`;
      });
    return {
      matched: true,
      answer: top.length ? `Most absent (last 14 days):\n${top.join('\n')}` : 'No absences recorded in the last 14 days.',
    };
  }

  // 7. Specific student lookup + attendance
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
      return {
        matched: true,
        answer: `${matchedStudent.name} (ID ${matchedStudent.id}) joined on ${matchedStudent.join_date}, after ${targetDate}.`,
      };
    }
    if (matchedStudent.left_date && targetDate >= matchedStudent.left_date) {
      return {
        matched: true,
        answer: `${matchedStudent.name} (ID ${matchedStudent.id}) left on ${matchedStudent.left_date}.`,
      };
    }
    const lunchAbs = data.absences.find(
      (a) => a.student_id === matchedStudent!.id && a.meal_date === targetDate && a.meal === 'lunch'
    );
    const dinnerAbs = data.absences.find(
      (a) => a.student_id === matchedStudent!.id && a.meal_date === targetDate && a.meal === 'dinner'
    );
    const pending = Math.max(0, matchedStudent.monthly_fee - matchedStudent.fees_paid);

    return {
      matched: true,
      answer: isMr
        ? `${matchedStudent.name} (ID ${matchedStudent.id}, रूम ${matchedStudent.room || '—'}) — ${targetDate}:\n• दुपारचे जेवण: ${
            lunchAbs ? `गैरहजर (${lunchAbs.marked_by})` : 'हजर'
          }\n• रात्रीचे जेवण: ${dinnerAbs ? `गैरहजर (${dinnerAbs.marked_by})` : 'हजर'}\n• बाकी शुल्क: ₹${pending}`
        : useDevanagari
        ? `${matchedStudent.name} (ID ${matchedStudent.id}, रूम ${matchedStudent.room || '—'}) — ${targetDate}:\n• लंच: ${
            lunchAbs ? `अनुपस्थित (${lunchAbs.marked_by})` : 'उपस्थित'
          }\n• डिनर: ${dinnerAbs ? `अनुपस्थित (${dinnerAbs.marked_by})` : 'उपस्थित'}\n• बकाया शुल्क: ₹${pending}`
        : `${matchedStudent.name} (ID ${matchedStudent.id}, Room ${matchedStudent.room || '—'}) on ${targetDate}:\n• Lunch: ${
            lunchAbs ? `Absent (marked by ${lunchAbs.marked_by})` : 'Present'
          }\n• Dinner: ${
            dinnerAbs ? `Absent (marked by ${dinnerAbs.marked_by})` : 'Present'
          }\n• Pending fee: ₹${pending}${matchedStudent.fee_due_date ? ` (Due ${matchedStudent.fee_due_date})` : ''}`,
    };
  }

  // 8. Who is absent list for targetDate
  if (/\b(who is absent|absent list|absentees|gairhajar|anupasthit)\b/i.test(low) || low.includes('गैरहजर') || low.includes('अनुपस्थित')) {
    const activeSet = new Set(active.map((s) => s.id));
    const lList = data.absences
      .filter((a) => a.meal_date === targetDate && a.meal === 'lunch' && activeSet.has(a.student_id))
      .map((a) => {
        const s = active.find((x) => x.id === a.student_id);
        return s ? `${s.name} (#${s.id})` : `#${a.student_id}`;
      });
    const dList = data.absences
      .filter((a) => a.meal_date === targetDate && a.meal === 'dinner' && activeSet.has(a.student_id))
      .map((a) => {
        const s = active.find((x) => x.id === a.student_id);
        return s ? `${s.name} (#${s.id})` : `#${a.student_id}`;
      });
    return {
      matched: true,
      answer: `Absentees on ${targetDate}:\n• Lunch (${lList.length}): ${lList.slice(0, 15).join(', ') || 'None'}\n• Dinner (${dList.length}): ${dList.slice(0, 15).join(', ') || 'None'}`,
    };
  }

  // 9. General summary fallback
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
  const tAbsL = data.absences.filter((a) => a.meal_date === data.tomorrow && a.meal === 'lunch').length;
  const tAbsD = data.absences.filter((a) => a.meal_date === data.tomorrow && a.meal === 'dinner').length;

  const isSummaryQuery = /\b(summary|today|tomorrow|yesterday|count|attendance|report|expected)\b/i.test(low) || low.includes('आज') || low.includes('उद्या') || low.includes('अहवाल') || low.includes('सारांश');

  return {
    matched: isSummaryQuery,
    answer: isMr
      ? `${targetDate} अहवाल (एकूण ${activeOnDate.length} विद्यार्थी):\n• दुपार: ${activeOnDate.length - lAbs} हजर, ${lAbs} गैरहजर\n• रात्री: ${activeOnDate.length - dAbs} हजर, ${dAbs} गैरहजर\n• उद्या (${data.tomorrow}) अपेक्षित: दुपार ${active.length - tAbsL}, रात्री ${active.length - tAbsD}`
      : useDevanagari
      ? `${targetDate} सारांश (कुल ${activeOnDate.length} छात्र):\n• लंच: ${activeOnDate.length - lAbs} उपस्थित, ${lAbs} अनुपस्थित\n• डिनर: ${activeOnDate.length - dAbs} उपस्थित, ${dAbs} अनुपस्थित\n• कल (${data.tomorrow}) अपेक्षित: लंच ${active.length - tAbsL}, डिनर ${active.length - tAbsD}`
      : `Summary for ${targetDate} (${activeOnDate.length} active students):\n• Lunch: ${activeOnDate.length - lAbs} present, ${lAbs} absent\n• Dinner: ${activeOnDate.length - dAbs} present, ${dAbs} absent\n• Tomorrow (${data.tomorrow}) expected: Lunch ${active.length - tAbsL}, Dinner ${active.length - tAbsD}`,
  };
}

export async function askAdminAi(question: string, lang: Lang): Promise<string> {
  const clean = question.trim().slice(0, 500);
  if (!clean) {
    return 'Ask a question about attendance, pending fees, menu, guest meals, or student history.';
  }

  if (BLOCKED_RE.test(clean)) {
    return 'Security Guardrail: I am strictly read-only for Admin queries. I cannot delete, modify, or reveal secrets/PINs.';
  }

  const targetDate = parseDateFromQuery(clean, istToday());
  const snapshot = await loadSafeSnapshot(targetDate);

  // PRIMARY ENGINE: Built-in zero-key spontaneous multilingual engine
  const local = deterministicAnswer(clean, lang, snapshot);
  if (local.matched) {
    return local.answer;
  }

  // SECONDARY OPTION (FUTURE SCOPE): Optional cloud LLM API key for open-ended queries
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    return local.answer;
  }

  const contextSummary = {
    mess: `${MESS_CONFIG.name} ${MESS_CONFIG.subtitle}`,
    today: snapshot.today,
    selectedUiLang: lang,
    deterministicFact: local.answer,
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
    // Seamlessly fall back to built-in answer
  }

  return local.answer;
}
