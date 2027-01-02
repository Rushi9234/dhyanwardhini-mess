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

const MR_DEV_WORDS = [
  'आहे', 'आहेत', 'नाही', 'नाहीत', 'किती', 'कोण', 'कोणाची', 'कोणाचे', 'कोणाला',
  'कोणते', 'उद्या', 'दुपार', 'रात्री', 'हजर', 'गैरहजर', 'पाहुण', 'विद्यार्थी',
  'अहवाल', 'थकीत', 'माहिती', 'सांगा', 'दाखवा', 'करा', 'काय', 'कसे', 'कधी',
  'कुठे', 'जेवण', 'जेवणार', 'सुट्टी', 'ॲडमिन', 'एकूण', 'रूम', 'नंबर', 'आहेस',
  'भरले', 'भरली', 'बंद', 'सुरू', 'झाले', 'का', 'पैसे', 'मागे', 'पुढील',
];

const HI_DEV_WORDS = [
  'है', 'हैं', 'नहीं', 'कितने', 'कितनी', 'कौन', 'किसकी', 'किसका', 'किसको',
  'कब', 'कहां', 'कहाँ', 'क्या', 'कैसे', 'बताओ', 'बताइए', 'दिखाओ', 'छात्र',
  'उपस्थित', 'अनुपस्थित', 'सारांश', 'बकाया', 'खाना', 'खाएंगे', 'लंच', 'डिनर',
  'दोपहर', 'रात', 'मेहमान', 'गेस्ट', 'कृपया', 'नमस्ते', 'कुल', 'छुट्टी',
  'एडमिन', 'बंद', 'चालू', 'हुआ', 'हुई', 'फीस', 'पैसे', 'जमा', 'अभी',
];

const MR_ROMAN_RE =
  /\b(aahe|ahe|ahet|nahi|nahit|kiti|kon|konachi|konacha|konache|konala|udya|gairhajar|hajar|vidyarthi|jevan|jevnar|dupar|ratri|ratricha|pahune|pahuna|sanga|dakhava|dakhva|kasa|kashi|kase|kay|thakit|ahval|sutti|band|saru|ekun|mala|tumhi|amhi|paishe)\b/i;

const HI_ROMAN_RE =
  /\b(hai|hain|nahin|kitne|kitni|kaun|kiski|kiska|kisko|kahan|kaha|kya|kaise|kaisa|kaisi|batao|bataiye|dikhao|chhatra|upasthit|anupasthit|khana|khayenge|bakaya|chhutti|mehman|kul|jama|kitna|abhi|mera|meri|unka|unki|hume|bata|karo|bhai)\b/i;

const EN_WORDS_RE =
  /\b(who|what|when|where|how|many|which|whose|is|are|was|were|did|does|list|show|tell|give|check|find|summary|report|total|count|pending|overdue|paid|collected|collection|revenue|income|absent|absentees|present|eating|cook|cooking|menu|guest|guests|extra|leave|holiday|closed|open|admin|admins|student|students|members|active|strength|details|info|history|today|tomorrow|yesterday|hello|hi|hey|help)\b/i;

/**
 * Detects the language of the admin's question text so replies match
 * what the user actually typed or spoke (Marathi -> Marathi, Hindi -> Hindi,
 * English -> English), falling back to the selected UI language if ambiguous.
 */
export function detectReplyLang(question: string, uiLang: Lang): Lang {
  const q = question.trim();
  const low = q.toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(q);

  if (hasDevanagari) {
    // Unique Marathi Devanagari characters
    if (/[ळॲऑ]/.test(q)) return 'mr';

    let mrScore = 0;
    let hiScore = 0;
    for (const w of MR_DEV_WORDS) {
      if (q.includes(w)) mrScore += w === 'आहे' || w === 'किती' || w === 'गैरहजर' || w === 'विद्यार्थी' ? 3 : 2;
    }
    for (const w of HI_DEV_WORDS) {
      if (q.includes(w)) hiScore += w === 'है' || w === 'कितने' || w === 'कितनी' || w === 'अनुपस्थित' || w === 'छात्र' ? 3 : 2;
    }
    if (mrScore > hiScore) return 'mr';
    if (hiScore > mrScore) return 'hi';
    return uiLang === 'hi' || uiLang === 'mr' ? uiLang : 'hi';
  }

  // Romanized script: score Marathish vs Hinglish vs English
  const mrMatches = low.match(new RegExp(MR_ROMAN_RE.source, 'gi'))?.length ?? 0;
  const hiMatches = low.match(new RegExp(HI_ROMAN_RE.source, 'gi'))?.length ?? 0;
  const enMatches = low.match(new RegExp(EN_WORDS_RE.source, 'gi'))?.length ?? 0;

  if (mrMatches > 0 && mrMatches >= hiMatches) return 'mr';
  if (hiMatches > 0 && hiMatches > mrMatches) return 'hi';
  if (enMatches > 0) return 'en';

  return uiLang;
}

function parseDateFromQuery(q: string, today: string): string | null {
  const low = q.toLowerCase();
  if (low.includes('tomorrow') || low.includes('उद्या') || low.includes('कल') || /\b(udya|kal)\b/i.test(low)) {
    return addDays(today, 1);
  }
  if (low.includes('yesterday') || low.includes('काल') || /\bkaal\b/i.test(low)) {
    return addDays(today, -1);
  }
  if (low.includes('today') || low.includes('आज') || /\baaj\b/i.test(low)) {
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

function mealLabel(meal: Meal, lang: Lang): string {
  if (lang === 'mr') return meal === 'lunch' ? 'दुपारचे जेवण' : 'रात्रीचे जेवण';
  if (lang === 'hi') return meal === 'lunch' ? 'लंच' : 'डिनर';
  return meal === 'lunch' ? 'Lunch' : 'Dinner';
}

function deterministicAnswer(
  question: string,
  replyLang: Lang,
  data: Awaited<ReturnType<typeof loadSafeSnapshot>>
): { answer: string; matched: boolean } {
  const q = question.trim();
  const low = q.toLowerCase();
  const active = data.students.filter((s) => s.left_date === null);
  const isMr = replyLang === 'mr';
  const isHi = replyLang === 'hi';
  const targetDate = parseDateFromQuery(q, data.today) ?? data.today;

  const activeOnDate = data.students.filter(
    (s) => s.join_date <= targetDate && (s.left_date === null || targetDate < s.left_date)
  );
  const activeSet = new Set(activeOnDate.map((s) => s.id));

  // 1. Greetings / Help
  if (
    /^(hi|hello|hey|namaste|namaskar|help|what can you do)\b/i.test(low) ||
    q.includes('नमस्ते') ||
    q.includes('नमस्कार') ||
    q.includes('मदद') ||
    q.includes('मदत') ||
    /\bkay karu\b/i.test(low)
  ) {
    return {
      matched: true,
      answer: isMr
        ? `नमस्कार! मी तुम्हाला मेसबद्दल ही माहिती लगेच देऊ शकतो:\n• आज / उद्याचे हजर आणि गैरहजर विद्यार्थी\n• किती जण जेवणार आहेत (स्वयंपाक संख्या)\n• बाकी किंवा थकीत फी (पैसे)\n• आजचा मेनू किंवा पाहुण्यांचे जेवण\n• एकूण विद्यार्थी / ॲडमिन / सुट्टीवर असलेले\n• कोणत्याही विद्यार्थ्याचा तपशील (नाव किंवा ID)`
        : isHi
        ? `नमस्ते! मैं आपको मेस के बारे में यह जानकारी तुरंत दे सकता हूँ:\n• आज / कल के उपस्थित और अनुपस्थित छात्र\n• कितने लोग खाना खाएंगे (कुकिंग गिनती)\n• बकाया या ओवरड्यू फीस (पैसे)\n• आज का मेनू और गेस्ट मील\n• कुल छात्र / एडमिन / छुट्टी पर छात्र\n• किसी भी छात्र की पूरी जानकारी (नाम या ID)`
        : `Hi! Ask me anything about your mess:\n• Who is absent or present today/tomorrow?\n• How many people are eating today (cooking count)?\n• Pending or overdue fees / total collected\n• Today's or tomorrow's menu & guest meals\n• Total students, admins, or students on leave\n• Any student's details by name or ID`,
    };
  }

  // 2. Mess closed check
  if (
    /\b(mess closed|is mess open|holiday|band aahe|band hai)\b/i.test(low) ||
    q.includes('मेस बंद') ||
    q.includes('सुट्टी आहे')
  ) {
    const cLunch = data.closures.some((c) => c.meal_date === targetDate && c.meal === 'lunch');
    const cDinner = data.closures.some((c) => c.meal_date === targetDate && c.meal === 'dinner');
    return {
      matched: true,
      answer: isMr
        ? `${targetDate} मेस स्थिती:\n• दुपार: ${cLunch ? 'बंद' : 'सुरू'}\n• रात्री: ${cDinner ? 'बंद' : 'सुरू'}`
        : isHi
        ? `${targetDate} मेस स्थिति:\n• लंच: ${cLunch ? 'बंद' : 'चालू'}\n• डिनर: ${cDinner ? 'बंद' : 'चालू'}`
        : `Mess status on ${targetDate}:\n• Lunch: ${cLunch ? 'Closed' : 'Open'}\n• Dinner: ${cDinner ? 'Closed' : 'Open'}`,
    };
  }

  // 3. Guest / Extra meals query
  if (
    /\b(guest|guests|extra meal|extra plate|pahune|pahuna|mehman)\b/i.test(low) ||
    q.includes('पाहुण') ||
    q.includes('गेस्ट') ||
    q.includes('मेहमान')
  ) {
    const totalPlates = data.guestMeals.reduce((acc, g) => acc + g.count, 0);
    const totalAmount = data.guestMeals.reduce((acc, g) => acc + g.count * g.rate, 0);
    const lines = data.guestMeals
      .slice(0, 8)
      .map(
        (g) =>
          `• ${g.meal_date} (${mealLabel(g.meal, replyLang)}): ${g.guest_name} (ID ${g.student_id}) ×${g.count} = ₹${g.count * g.rate}`
      )
      .join('\n');

    if (data.guestMeals.length === 0) {
      return {
        matched: true,
        answer: isMr
          ? 'सध्या पाहुण्यांच्या जेवणाची कोणतीही नोंद नाही.'
          : isHi
          ? 'अभी तक किसी गेस्ट मील की एंट्री नहीं है।'
          : 'No guest or extra meals recorded yet.',
      };
    }

    return {
      matched: true,
      answer: isMr
        ? `पाहुण्यांचे जेवण: एकूण ${totalPlates} प्लेट्स, रक्कम ₹${totalAmount.toLocaleString('en-IN')}\n${lines}`
        : isHi
        ? `गेस्ट मील: कुल ${totalPlates} प्लेट, राशि ₹${totalAmount.toLocaleString('en-IN')}\n${lines}`
        : `Guest meals: ${totalPlates} plates totaling ₹${totalAmount.toLocaleString('en-IN')}.\n${lines}`,
    };
  }

  // 4. Menu query
  if (
    /\b(menu|food|khana|jevan|meal today|what is cooking|lunch menu|dinner menu)\b/i.test(low) ||
    q.includes('मेनू') ||
    q.includes('जेवण') ||
    q.includes('खाना') ||
    q.includes('भाजी')
  ) {
    const notSet = isMr ? 'ठरवलेले नाही' : isHi ? 'सेट नहीं है' : 'Not set';
    const lunch = data.menus.find((m) => m.meal_date === targetDate && m.meal === 'lunch')?.items || notSet;
    const dinner = data.menus.find((m) => m.meal_date === targetDate && m.meal === 'dinner')?.items || notSet;
    return {
      matched: true,
      answer: isMr
        ? `${targetDate} चा मेनू:\n• दुपार: ${lunch}\n• रात्री: ${dinner}`
        : isHi
        ? `${targetDate} का मेनू:\n• लंच: ${lunch}\n• डिनर: ${dinner}`
        : `Menu for ${targetDate}:\n• Lunch: ${lunch}\n• Dinner: ${dinner}`,
    };
  }

  // 5. Total collected / revenue query
  if (
    /\b(collected|collection|revenue|income|earned|jama|kitna jama|kiti jama)\b/i.test(low) ||
    q.includes('एकूण जमा') ||
    q.includes('किती जमा') ||
    q.includes('कितना जमा') ||
    q.includes('कमाई')
  ) {
    const totalCollected = active.reduce((acc, s) => acc + s.fees_paid, 0);
    const totalExpected = active.reduce((acc, s) => acc + s.monthly_fee, 0);
    const totalPending = Math.max(0, totalExpected - totalCollected);
    const guestRev = data.guestMeals.reduce((acc, g) => acc + g.count * g.rate, 0);
    return {
      matched: true,
      answer: isMr
        ? `फीस जमा तपशील:\n• जमा फी: ₹${totalCollected.toLocaleString('en-IN')}\n• बाकी फी: ₹${totalPending.toLocaleString('en-IN')}\n• पाहुण्यांचे जेवण उत्पन्न: ₹${guestRev.toLocaleString('en-IN')}`
        : isHi
        ? `फीस जमा विवरण:\n• जमा फीस: ₹${totalCollected.toLocaleString('en-IN')}\n• बकाया फीस: ₹${totalPending.toLocaleString('en-IN')}\n• गेस्ट मील आय: ₹${guestRev.toLocaleString('en-IN')}`
        : `Fee collection summary:\n• Collected: ₹${totalCollected.toLocaleString('en-IN')}\n• Pending: ₹${totalPending.toLocaleString('en-IN')}\n• Guest meals revenue: ₹${guestRev.toLocaleString('en-IN')}`,
    };
  }

  // 6. Fee / paishe / overdue query
  if (
    /\b(fee|fees|paishe|paise|paisa|money|pending|overdue|due|dues|payment|baki|bakaya|thakit)\b/i.test(low) ||
    q.includes('शुल्क') ||
    q.includes('बाकी') ||
    q.includes('पैसे') ||
    q.includes('थकीत') ||
    q.includes('फी')
  ) {
    const onlyOverdue = /\b(overdue|passed|expired|late|thakit)\b/i.test(low) || q.includes('थकीत');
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
          ? `सर्व ${active.length} विद्यार्थ्यांची फी पूर्ण भरलेली आहे (एकूण जमा: ₹${totalCollected.toLocaleString('en-IN')}).`
          : isHi
          ? `सभी ${active.length} छात्रों की फीस जमा है (कुल जमा: ₹${totalCollected.toLocaleString('en-IN')})।`
          : onlyOverdue
          ? `No overdue fees right now. Total collected: ₹${totalCollected.toLocaleString('en-IN')}.`
          : `All ${active.length} active students have paid in full (Total collected: ₹${totalCollected.toLocaleString('en-IN')}).`,
      };
    }

    const dueWord = isMr ? 'देय' : isHi ? 'देय' : 'Due';
    const topLines = pendingList
      .slice(0, 12)
      .map(
        (s) =>
          `• ID ${s.id} ${s.name} (${s.room || '—'}): ₹${s.pending}${
            s.fee_due_date ? ` · ${dueWord} ${s.fee_due_date}` : ''
          }`
      )
      .join('\n');
    const more =
      pendingList.length > 12
        ? isMr
          ? `\n...आणि आणखी ${pendingList.length - 12} विद्यार्थी.`
          : isHi
          ? `\n...और ${pendingList.length - 12} छात्र।`
          : `\n...and ${pendingList.length - 12} more.`
        : '';

    return {
      matched: true,
      answer: isMr
        ? `${onlyOverdue ? 'थकीत' : 'एकूण बाकी'} फी: ₹${totalPending.toLocaleString('en-IN')} (${pendingList.length} विद्यार्थी), जमा: ₹${totalCollected.toLocaleString('en-IN')}\n${topLines}${more}`
        : isHi
        ? `${onlyOverdue ? 'ओवरड्यू' : 'कुल बकाया'} फीस: ₹${totalPending.toLocaleString('en-IN')} (${pendingList.length} छात्र), जमा: ₹${totalCollected.toLocaleString('en-IN')}\n${topLines}${more}`
        : `${onlyOverdue ? 'Overdue' : 'Pending'} fees: ₹${totalPending.toLocaleString('en-IN')} across ${pendingList.length} students (Collected: ₹${totalCollected.toLocaleString('en-IN')}):\n${topLines}${more}`,
    };
  }

  // 7. Count of students / admins
  if (
    /\b(how many students|total students|active students|admin|admins|strength|kiti vidyarthi|kitne chhatra)\b/i.test(low) ||
    q.includes('किती विद्यार्थी') ||
    q.includes('कितने छात्र') ||
    q.includes('एडमिन') ||
    q.includes('ॲडमिन')
  ) {
    const admins = active.filter((s) => s.is_admin);
    const leftCount = data.students.filter((s) => s.left_date !== null).length;
    const adminNames = admins.map((a) => `#${a.id} ${a.name}`).join(', ');
    return {
      matched: true,
      answer: isMr
        ? `एकूण सक्रिय विद्यार्थी: ${active.length} (माजी: ${leftCount})\nॲडमिन (${admins.length}): ${adminNames}`
        : isHi
        ? `कुल सक्रिय छात्र: ${active.length} (पूर्व: ${leftCount})\nएडमिन (${admins.length}): ${adminNames}`
        : `Active students: ${active.length} (Left/Archived: ${leftCount})\nAdmins (${admins.length}): ${adminNames}`,
    };
  }

  // 8. Most absent / top absentees
  if (
    /\b(most absent|top absent|frequent|maximum absent)\b/i.test(low) ||
    q.includes('सर्वाधिक गैरहजर') ||
    q.includes('जास्त गैरहजर') ||
    q.includes('ज्यादा अनुपस्थित')
  ) {
    const counts = new Map<number, number>();
    for (const a of data.absences) {
      counts.set(a.student_id, (counts.get(a.student_id) ?? 0) + 1);
    }
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, n]) => {
        const s = data.students.find((x) => x.id === id);
        return isMr
          ? `• ID ${id} ${s?.name ?? 'अज्ञात'}: ${n} वेळा गैरहजर`
          : isHi
          ? `• ID ${id} ${s?.name ?? 'अज्ञात'}: ${n} बार अनुपस्थित`
          : `• ID ${id} ${s?.name ?? 'Unknown'}: ${n} meals absent`;
      });
    return {
      matched: true,
      answer: top.length
        ? isMr
          ? `गेल्या १४ दिवसांत सर्वाधिक गैरहजर:\n${top.join('\n')}`
          : isHi
          ? `पिछले 14 दिनों में सबसे ज्यादा अनुपस्थित:\n${top.join('\n')}`
          : `Most absent (last 14 days):\n${top.join('\n')}`
        : isMr
        ? 'गेल्या १४ दिवसांत कोणीही गैरहजर नाही.'
        : isHi
        ? 'पिछले 14 दिनों में कोई अनुपस्थित नहीं है।'
        : 'No absences recorded in the last 14 days.',
    };
  }

  // 9. Specific student lookup + attendance + fee info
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
        answer: isMr
          ? `${matchedStudent.name} (ID ${matchedStudent.id}) यांनी ${matchedStudent.join_date} रोजी प्रवेश घेतला आहे (${targetDate} नंतर).`
          : isHi
          ? `${matchedStudent.name} (ID ${matchedStudent.id}) ने ${matchedStudent.join_date} को जॉइन किया (${targetDate} के बाद)।`
          : `${matchedStudent.name} (ID ${matchedStudent.id}) joined on ${matchedStudent.join_date}, after ${targetDate}.`,
      };
    }
    if (matchedStudent.left_date && targetDate >= matchedStudent.left_date) {
      return {
        matched: true,
        answer: isMr
          ? `${matchedStudent.name} (ID ${matchedStudent.id}) यांनी ${matchedStudent.left_date} रोजी मेस सोडली आहे.`
          : isHi
          ? `${matchedStudent.name} (ID ${matchedStudent.id}) ने ${matchedStudent.left_date} को मेस छोड़ा।`
          : `${matchedStudent.name} (ID ${matchedStudent.id}) left on ${matchedStudent.left_date}.`,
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
          }\n• रात्रीचे जेवण: ${dinnerAbs ? `गैरहजर (${dinnerAbs.marked_by})` : 'हजर'}\n• बाकी फी: ₹${pending}${
            matchedStudent.fee_due_date ? ` (देय: ${matchedStudent.fee_due_date})` : ''
          }`
        : isHi
        ? `${matchedStudent.name} (ID ${matchedStudent.id}, रूम ${matchedStudent.room || '—'}) — ${targetDate}:\n• लंच: ${
            lunchAbs ? `अनुपस्थित (${lunchAbs.marked_by})` : 'उपस्थित'
          }\n• डिनर: ${dinnerAbs ? `अनुपस्थित (${dinnerAbs.marked_by})` : 'उपस्थित'}\n• बकाया फीस: ₹${pending}${
            matchedStudent.fee_due_date ? ` (देय: ${matchedStudent.fee_due_date})` : ''
          }`
        : `${matchedStudent.name} (ID ${matchedStudent.id}, Room ${matchedStudent.room || '—'}) on ${targetDate}:\n• Lunch: ${
            lunchAbs ? `Absent (marked by ${lunchAbs.marked_by})` : 'Present'
          }\n• Dinner: ${
            dinnerAbs ? `Absent (marked by ${dinnerAbs.marked_by})` : 'Present'
          }\n• Pending fee: ₹${pending}${matchedStudent.fee_due_date ? ` (Due ${matchedStudent.fee_due_date})` : ''}`,
    };
  }

  // 10. Who is absent / on leave list for targetDate
  if (
    /\b(who is absent|absent list|absentees|on leave|leave|gairhajar|anupasthit|sutti|chhutti)\b/i.test(low) ||
    q.includes('गैरहजर') ||
    q.includes('अनुपस्थित') ||
    q.includes('सुट्टी') ||
    q.includes('छुट्टी')
  ) {
    const lList = data.absences
      .filter((a) => a.meal_date === targetDate && a.meal === 'lunch' && activeSet.has(a.student_id))
      .map((a) => {
        const s = activeOnDate.find((x) => x.id === a.student_id);
        return s ? `${s.name} (#${s.id})` : `#${a.student_id}`;
      });
    const dList = data.absences
      .filter((a) => a.meal_date === targetDate && a.meal === 'dinner' && activeSet.has(a.student_id))
      .map((a) => {
        const s = activeOnDate.find((x) => x.id === a.student_id);
        return s ? `${s.name} (#${s.id})` : `#${a.student_id}`;
      });
    const none = isMr ? 'कोणी नाही' : isHi ? 'कोई नहीं' : 'None';
    return {
      matched: true,
      answer: isMr
        ? `${targetDate} गैरहजर विद्यार्थी:\n• दुपार (${lList.length}): ${lList.slice(0, 15).join(', ') || none}\n• रात्री (${dList.length}): ${dList.slice(0, 15).join(', ') || none}`
        : isHi
        ? `${targetDate} अनुपस्थित छात्र:\n• लंच (${lList.length}): ${lList.slice(0, 15).join(', ') || none}\n• डिनर (${dList.length}): ${dList.slice(0, 15).join(', ') || none}`
        : `Absentees on ${targetDate}:\n• Lunch (${lList.length}): ${lList.slice(0, 15).join(', ') || none}\n• Dinner (${dList.length}): ${dList.slice(0, 15).join(', ') || none}`,
    };
  }

  // 11. Cooking count / eating count / general summary
  const lAbs = data.absences.filter(
    (a) => a.meal_date === targetDate && a.meal === 'lunch' && activeSet.has(a.student_id)
  ).length;
  const dAbs = data.absences.filter(
    (a) => a.meal_date === targetDate && a.meal === 'dinner' && activeSet.has(a.student_id)
  ).length;
  const tAbsL = data.absences.filter((a) => a.meal_date === data.tomorrow && a.meal === 'lunch').length;
  const tAbsD = data.absences.filter((a) => a.meal_date === data.tomorrow && a.meal === 'dinner').length;

  const isSummaryQuery =
    /\b(summary|today|tomorrow|yesterday|count|attendance|report|expected|eating|cook|cooking|jevnar|khayenge)\b/i.test(low) ||
    q.includes('आज') ||
    q.includes('उद्या') ||
    q.includes('अहवाल') ||
    q.includes('सारांश') ||
    q.includes('जेवणार') ||
    q.includes('खाएंगे');

  return {
    matched: isSummaryQuery,
    answer: isMr
      ? `${targetDate} अहवाल (एकूण ${activeOnDate.length} विद्यार्थी):\n• दुपार: ${activeOnDate.length - lAbs} हजर, ${lAbs} गैरहजर\n• रात्री: ${activeOnDate.length - dAbs} हजर, ${dAbs} गैरहजर\n• उद्या (${data.tomorrow}) अपेक्षित: दुपार ${active.length - tAbsL}, रात्री ${active.length - tAbsD}`
      : isHi
      ? `${targetDate} सारांश (कुल ${activeOnDate.length} छात्र):\n• लंच: ${activeOnDate.length - lAbs} उपस्थित, ${lAbs} अनुपस्थित\n• डिनर: ${activeOnDate.length - dAbs} उपस्थित, ${dAbs} अनुपस्थित\n• कल (${data.tomorrow}) अपेक्षित: लंच ${active.length - tAbsL}, डिनर ${active.length - tAbsD}`
      : `Summary for ${targetDate} (${activeOnDate.length} active students):\n• Lunch: ${activeOnDate.length - lAbs} present, ${lAbs} absent\n• Dinner: ${activeOnDate.length - dAbs} present, ${dAbs} absent\n• Tomorrow (${data.tomorrow}) expected: Lunch ${active.length - tAbsL}, Dinner ${active.length - tAbsD}`,
  };
}

export async function askAdminAi(question: string, lang: Lang): Promise<string> {
  const clean = question.trim().slice(0, 500);
  if (!clean) {
    return lang === 'mr'
      ? 'उपस्थिती, बाकी फी, मेनू किंवा विद्यार्थ्याबद्दल प्रश्न विचारा.'
      : lang === 'hi'
      ? 'उपस्थिति, बकाया फीस, मेनू या छात्र के बारे में पूछें।'
      : 'Ask a question about attendance, pending fees, menu, guest meals, or student history.';
  }

  const replyLang = detectReplyLang(clean, lang);

  if (BLOCKED_RE.test(clean)) {
    return replyLang === 'mr'
      ? 'सुरक्षा नियम: मी फक्त वाचनापुरता (Read-only) आहे. मी डेटा डिलीट, बदल किंवा पासवर्ड/PIN दाखवू शकत नाही.'
      : replyLang === 'hi'
      ? 'सुरक्षा नियम: मैं केवल पढ़ने (Read-only) के लिए हूँ। मैं डेटा डिलीट, बदल या पासवर्ड/PIN नहीं दिखा सकता।'
      : 'Security Guardrail: I am strictly read-only for Admin queries. I cannot delete, modify, or reveal secrets/PINs.';
  }

  const targetDate = parseDateFromQuery(clean, istToday());
  const snapshot = await loadSafeSnapshot(targetDate);

  // PRIMARY ENGINE: Built-in zero-key spontaneous multilingual engine
  const local = deterministicAnswer(clean, replyLang, snapshot);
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
    replyLanguage: replyLang,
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
- ALWAYS reply strictly in ${replyLang === 'mr' ? 'Marathi (Devanagari)' : replyLang === 'hi' ? 'Hindi (Devanagari)' : 'English'}.
- Never invent numbers; rely only on the provided JSON facts.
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
