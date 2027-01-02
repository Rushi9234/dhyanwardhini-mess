import { cookies } from 'next/headers';
import { diffDays, istToday } from '@/lib/dates';
import { normalizeLang } from '@/lib/i18n';
import { getStudentTodayData } from '@/server/attendance';
import { requireStudent } from '@/server/session';
import { TodayClient } from '@/components/student/TodayClient';

export default async function TodayPage() {
  const student = await requireStudent();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const data = await getStudentTodayData(student);
  const firstName = student.name.split(' ')[0] || student.name;

  const pending = Math.max(0, student.monthly_fee - student.fees_paid);
  const today = istToday();
  let feeReminder: { pending: number; dueDate: string; overdue: boolean; daysLeft: number } | null = null;
  if (pending > 0 && student.fee_due_date) {
    const daysLeft = diffDays(today, student.fee_due_date);
    if (daysLeft <= 3) {
      feeReminder = {
        pending,
        dueDate: student.fee_due_date,
        overdue: daysLeft < 0,
        daysLeft,
      };
    }
  }

  return (
    <TodayClient
      lang={lang}
      firstName={firstName}
      initialData={data}
      feeReminder={feeReminder}
    />
  );
}
