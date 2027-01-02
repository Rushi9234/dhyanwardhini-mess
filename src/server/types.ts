import type { Lang } from '@/lib/i18n';

export type Meal = 'lunch' | 'dinner';

export interface StudentRow {
  id: number;
  name: string;
  room: string;
  pin_hash: string;
  must_change_pin: boolean;
  session_version: number;
  lang: Lang;
  join_date: string;
  left_date: string | null;
  is_admin: boolean;
  monthly_fee: number;
  fees_paid: number;
  fee_due_date: string | null;
  phone: string;
  email: string;
  last_renewal_date: string | null;
  notices_read_at: string;
  created_at: string;
}

export interface AbsenceRow {
  student_id: number;
  meal_date: string;
  meal: Meal;
  marked_by: 'student' | 'admin';
  created_at: string;
}

export interface MenuRow {
  meal_date: string;
  meal: Meal;
  items: string;
}

export interface ClosureRow {
  meal_date: string;
  meal: Meal;
}

export interface SettingsRow {
  id: boolean;
  lunch_deadline: string;
  dinner_deadline: string;
  admin_password_hash: string;
  admin_session_version: number;
}

export interface NoticeRow {
  id: number;
  kind: 'menu' | 'closed';
  payload: Record<string, string>;
  created_at: string;
}

export interface DailyCountRow {
  meal_date: string;
  meal: Meal;
  total: number;
  absent: number;
  present: number;
  closed: boolean;
}

export interface GuestMealRow {
  id: number;
  student_id: number;
  guest_name: string;
  meal_date: string;
  meal: Meal;
  count: number;
  rate: number;
  created_at: string;
}
