import 'server-only';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { addDays, diffDays, istNowParts, istToday, weekdayIndex } from '@/lib/dates';
import type {
  AbsenceRow,
  ClosureRow,
  DailyCountRow,
  GuestMealRow,
  Meal,
  MenuRow,
  NoticeRow,
  SettingsRow,
  StudentRow,
} from './types';

interface LoginAttempt {
  key: string;
  at: string;
}

interface AuditEntry {
  id: number;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface DemoDatabase {
  initialized: boolean;
  nextStudentId: number;
  nextNoticeId: number;
  nextAuditId: number;
  nextGuestMealId?: number;
  students: StudentRow[];
  absences: AbsenceRow[];
  guestMeals?: GuestMealRow[];
  menus: MenuRow[];
  closures: ClosureRow[];
  settings: SettingsRow;
  notices: NoticeRow[];
  loginAttempts: LoginAttempt[];
  auditLog: AuditEntry[];
}

const DEMO_FILE = path.join(os.tmpdir(), 'dhyanwardhini-demo.json');

const SAMPLE_NAMES = [
  'Aarav Kulkarni', 'Sneha Deshmukh', 'Rohan Pawar', 'Pooja Shinde', 'Aditya Joshi',
  'Neha Gaikwad', 'Omkar Bhosale', 'Isha Chavan', 'Kunal More', 'Riya Sawant',
  'Yash Kadam', 'Tanvi Naik', 'Rushikesh Jadhav', 'Pranav Salunkhe', 'Anjali Mane',
  'Siddharth Kale', 'Mrunal Patil', 'Vedant Thorat', 'Shruti Gokhale', 'Harsh Wagh',
  'Nikita Dixit', 'Tejas Nikam', 'Aishwarya Rane', 'Sahil Shaikh', 'Komal Bhagat',
  'Atharva Limaye', 'Divya Kamble', 'Gaurav Ingle', 'Sakshi Phadke', 'Nikhil Borse',
  'Manasi Apte', 'Chetan Zope', 'Prachi Jagtap', 'Abhishek Rao', 'Vaishnavi Dhole',
  'Karan Mehta', 'Rutuja Sathe', 'Akshay Lad', 'Gauri Pathak', 'Mayur Gite',
  'Swati Khot', 'Parth Desai', 'Samruddhi Bapat', 'Imran Khan', 'Ketaki Vaidya',
  'Suraj Yadav', 'Janhavi Oak', 'Tushar Barve', 'Payal Surve', 'Ajinkya Hande',
];

const WEEKLY_MENU: [string, string][] = [
  ['Veg pulao, dal fry, raita, papad', 'Puri, chole, sheera'],
  ['Chapati, bhindi, dal, rice', 'Chapati, matki usal, rice'],
  ['Chapati, aloo gobi, dal, rice', 'Masala rice, kadhi, papad'],
  ['Chapati, paneer, dal, rice', 'Chapati, sev tamatar, rice'],
  ['Chapati, baingan, dal, rice', 'Pav bhaji, tak'],
  ['Chapati, rajma, rice, salad', 'Chapati, mix veg, rice'],
  ['Chapati, methi, dal, rice', 'Idli, sambar, chutney'],
];

function deterministicRand(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

declare global {
  var __demoDb: DemoDatabase | undefined;
}

function createInitialDb(): DemoDatabase {
  const today = istToday();
  const joinDate = addDays(today, -60);
  const nowIso = new Date().toISOString();

  const envPin = process.env.DEMO_STUDENT_PIN?.trim();
  const envAdminPw = process.env.DEMO_ADMIN_PASSWORD?.trim();
  const defaultPin = envPin && /^\d{6}$/.test(envPin) ? envPin : '123456';
  const defaultAdminPw = envAdminPw && envAdminPw.length >= 6 ? envAdminPw : 'admin123';

  const pinHash = bcrypt.hashSync(defaultPin, 10);
  const demoZeroPinHash = defaultPin === '123456' ? pinHash : bcrypt.hashSync('123456', 10);
  const adminHash = bcrypt.hashSync(defaultAdminPw, 10);

  const demoUser: StudentRow = {
    id: 0,
    name: 'Demo Student',
    room: 'D-101',
    pin_hash: demoZeroPinHash,
    must_change_pin: false,
    session_version: 1,
    lang: 'en',
    join_date: joinDate,
    left_date: null,
    is_admin: true,
    monthly_fee: 3000,
    fees_paid: 1500,
    fee_due_date: addDays(today, 1),
    phone: '9800000000',
    email: 'demo@mess.local',
    last_renewal_date: addDays(today, -30),
    notices_read_at: nowIso,
    created_at: nowIso,
  };

  const students: StudentRow[] = [
    demoUser,
    ...SAMPLE_NAMES.map((name, idx): StudentRow => {
    const id = idx + 1;
    const isAdmin = id === 1 || id === 13;
    const monthlyFee = 3000;
    const feesPaid = id === 13 ? 1500 : id % 4 === 0 ? 1500 : id % 7 === 0 ? 0 : 3000;
    const feeDueDate =
      id === 13
        ? addDays(today, 1)
        : feesPaid < monthlyFee
        ? addDays(today, (id % 5) - 1)
        : addDays(today, 10);

    return {
      id,
      name,
      room: `${idx < 25 ? 'A-' : 'B-'}${101 + (idx % 25)}`,
      pin_hash: pinHash,
      must_change_pin: false,
      session_version: 1,
      lang: 'en',
      join_date: joinDate,
      left_date: null,
      is_admin: isAdmin,
      monthly_fee: monthlyFee,
      fees_paid: feesPaid,
      fee_due_date: feeDueDate,
      phone: `98${String(10000000 + id * 12345).slice(0, 8)}`,
      email: `student${id}@mess.local`,
      last_renewal_date: addDays(today, -30),
      notices_read_at: nowIso,
      created_at: nowIso,
    };
  }),
  ];

  const absences: AbsenceRow[] = [];
  for (let offset = -45; offset <= 1; offset++) {
    const d = addDays(today, offset);
    const wd = weekdayIndex(d);
    for (const s of students) {
      for (const meal of ['lunch', 'dinner'] as Meal[]) {
        if ((s.id === 0 || s.id === 13) && (d === today || d === addDays(today, 1))) continue;
        const threshold =
          (wd === 0 ? 0.24 : wd === 6 ? 0.17 : 0.07) +
          (meal === 'dinner' ? 0.03 : 0) +
          (s.id % 11 === 0 ? 0.12 : 0);
        if (deterministicRand(`${d}|${meal}|${s.id}`) < threshold) {
          absences.push({
            student_id: s.id,
            meal_date: d,
            meal,
            marked_by: 'student',
            created_at: nowIso,
          });
        }
      }
    }
  }
  const futureLeave = addDays(today, 4);
  absences.push(
    { student_id: 0, meal_date: futureLeave, meal: 'lunch', marked_by: 'student', created_at: nowIso },
    { student_id: 0, meal_date: futureLeave, meal: 'dinner', marked_by: 'student', created_at: nowIso },
    { student_id: 13, meal_date: futureLeave, meal: 'lunch', marked_by: 'student', created_at: nowIso },
    { student_id: 13, meal_date: futureLeave, meal: 'dinner', marked_by: 'student', created_at: nowIso }
  );

  const menus: MenuRow[] = [];
  for (let offset = -2; offset <= 7; offset++) {
    const d = addDays(today, offset);
    const [lunch, dinner] = WEEKLY_MENU[weekdayIndex(d)];
    menus.push({ meal_date: d, meal: 'lunch', items: lunch });
    menus.push({ meal_date: d, meal: 'dinner', items: dinner });
  }

  return {
    initialized: true,
    nextStudentId: SAMPLE_NAMES.length + 1,
    nextNoticeId: 2,
    nextAuditId: 1,
    nextGuestMealId: 3,
    students,
    absences,
    guestMeals: [
      {
        id: 1,
        student_id: 0,
        guest_name: 'Rohan (Friend)',
        meal_date: today,
        meal: 'lunch',
        count: 1,
        rate: 80,
        created_at: nowIso,
      },
      {
        id: 2,
        student_id: 13,
        guest_name: 'Parent Visit',
        meal_date: addDays(today, -1),
        meal: 'dinner',
        count: 2,
        rate: 80,
        created_at: nowIso,
      },
    ],
    menus,
    closures: [],
    settings: {
      id: true,
      lunch_deadline: '10:30:00',
      dinner_deadline: '17:30:00',
      admin_password_hash: adminHash,
      admin_session_version: 1,
    },
    notices: [
      {
        id: 1,
        kind: 'menu',
        payload: {
          date: today,
          lunch: WEEKLY_MENU[weekdayIndex(today)][0],
          dinner: WEEKLY_MENU[weekdayIndex(today)][1],
        },
        created_at: nowIso,
      },
    ],
    loginAttempts: [],
    auditLog: [],
  };
}

export function getDemoDb(): DemoDatabase {
  if (globalThis.__demoDb) {
    return globalThis.__demoDb;
  }
  try {
    if (fs.existsSync(DEMO_FILE)) {
      const raw = fs.readFileSync(DEMO_FILE, 'utf8');
      globalThis.__demoDb = JSON.parse(raw) as DemoDatabase;
      return globalThis.__demoDb;
    }
  } catch {
    // Fall back to fresh seed
  }
  const db = createInitialDb();
  globalThis.__demoDb = db;
  saveDemoDb();
  return db;
}

export function saveDemoDb(): void {
  if (!globalThis.__demoDb) return;
  try {
    fs.writeFileSync(DEMO_FILE, JSON.stringify(globalThis.__demoDb), 'utf8');
  } catch {
    // Ignore read-only filesystem edge cases
  }
}

export function demoMealOpen(date: string, meal: Meal, at: Date = new Date()): boolean {
  const db = getDemoDb();
  const { date: today, hours, minutes, seconds } = istNowParts(at);
  if (date > today) return true;
  if (date < today) return false;
  const deadline = meal === 'lunch' ? db.settings.lunch_deadline : db.settings.dinner_deadline;
  const [dh, dm, ds = 0] = deadline.split(':').map(Number);
  const nowSec = hours * 3600 + minutes * 60 + seconds;
  const deadSec = dh * 3600 + dm * 60 + ds;
  return nowSec < deadSec;
}

export function demoSetMyAbsence(
  studentId: number,
  from: string,
  to: string,
  meals: Meal[],
  absent: boolean,
  at: Date = new Date()
): number {
  if (!absent) {
    throw new Error('ABSENCE_LOCKED');
  }
  const db = getDemoDb();
  const span = diffDays(from, to);
  if (span < 0 || span > 60) {
    throw new Error('BAD_RANGE');
  }
  const student = db.students.find((s) => s.id === studentId && s.left_date === null);
  if (!student) {
    throw new Error('NO_STUDENT');
  }

  const targets: { date: string; meal: Meal }[] = [];
  for (let i = 0; i <= span; i++) {
    const d = addDays(from, i);
    for (const m of meals) {
      const closed = db.closures.some((c) => c.meal_date === d && c.meal === m);
      if (!closed && demoMealOpen(d, m, at)) {
        targets.push({ date: d, meal: m });
      }
    }
  }

  if (targets.length === 0) {
    throw new Error('DEADLINE_PASSED');
  }

  let changed = 0;
  if (absent) {
    const nowIso = new Date().toISOString();
    for (const t of targets) {
      const exists = db.absences.some(
        (a) => a.student_id === studentId && a.meal_date === t.date && a.meal === t.meal
      );
      if (!exists) {
        db.absences.push({
          student_id: studentId,
          meal_date: t.date,
          meal: t.meal,
          marked_by: 'student',
          created_at: nowIso,
        });
        changed++;
      }
    }
  } else {
    const openSet = new Set(targets.map((t) => `${t.date}|${t.meal}`));
    const before = db.absences.length;
    db.absences = db.absences.filter(
      (a) =>
        !(
          a.student_id === studentId &&
          openSet.has(`${a.meal_date}|${a.meal}`)
        )
    );
    changed = before - db.absences.length;
  }

  saveDemoDb();
  return changed;
}

export function demoAdminSetAbsence(
  ids: number[],
  date: string,
  meals: Meal[],
  absent: boolean
): { done: number[]; missing: number[] } {
  const db = getDemoDb();
  const uniqueIds = Array.from(new Set(ids));
  const ok = db.students
    .filter(
      (s) =>
        uniqueIds.includes(s.id) &&
        s.join_date <= date &&
        (s.left_date === null || date < s.left_date)
    )
    .map((s) => s.id)
    .sort((a, b) => a - b);

  const okSet = new Set(ok);
  const missing = uniqueIds.filter((i) => !okSet.has(i)).sort((a, b) => a - b);

  if (absent) {
    const nowIso = new Date().toISOString();
    for (const id of ok) {
      for (const m of meals) {
        const exists = db.absences.some(
          (a) => a.student_id === id && a.meal_date === date && a.meal === m
        );
        if (!exists) {
          db.absences.push({
            student_id: id,
            meal_date: date,
            meal: m,
            marked_by: 'admin',
            created_at: nowIso,
          });
        }
      }
    }
  } else {
    const mealSet = new Set(meals);
    db.absences = db.absences.filter(
      (a) => !(okSet.has(a.student_id) && a.meal_date === date && mealSet.has(a.meal))
    );
  }

  db.auditLog.push({
    id: db.nextAuditId++,
    action: 'admin_set_absence',
    details: { ids: ok, date, meals, absent },
    created_at: new Date().toISOString(),
  });
  saveDemoDb();
  return { done: ok, missing };
}

export function demoDailyCounts(from: string, to: string): DailyCountRow[] {
  const db = getDemoDb();
  const span = diffDays(from, to);
  const rows: DailyCountRow[] = [];

  for (let i = 0; i <= span; i++) {
    const d = addDays(from, i);
    const activeStudents = db.students.filter(
      (s) => s.join_date <= d && (s.left_date === null || d < s.left_date)
    );
    const activeSet = new Set(activeStudents.map((s) => s.id));
    const total = activeStudents.length;

    for (const meal of ['lunch', 'dinner'] as Meal[]) {
      const absent = db.absences.filter(
        (a) => a.meal_date === d && a.meal === meal && activeSet.has(a.student_id)
      ).length;
      const closed = db.closures.some((c) => c.meal_date === d && c.meal === meal);
      rows.push({
        meal_date: d,
        meal,
        total,
        absent,
        present: total - absent,
        closed,
      });
    }
  }

  return rows;
}
