import { cookies } from 'next/headers';
import { diffDays, istToday, isYmd } from '@/lib/dates';
import { normalizeLang } from '@/lib/i18n';
import { getDashboardData } from '@/server/reports';
import { listGuestMeals } from '@/server/guest-meals';
import { listActiveMembers } from '@/server/members';
import { requireAdmin } from '@/server/session';
import { DashboardClient } from '@/components/admin/DashboardClient';

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; days?: string }>;
}) {
  const { student } = await requireAdmin();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const params = await searchParams;

  const selectedDate = params.d && isYmd(params.d) ? params.d : undefined;
  const rawDays = Number(params.days ?? '14');
  const daysRange: 7 | 14 | 30 =
    rawDays === 7 || rawDays === 30 ? rawDays : 14;

  const [data, guestMeals, members] = await Promise.all([
    getDashboardData(selectedDate, daysRange),
    listGuestMeals(30),
    listActiveMembers(),
  ]);

  const today = istToday();
  const overdueStudents = members
    .filter((m) => {
      const pending = Math.max(0, m.monthly_fee - m.fees_paid);
      return pending > 0 && m.fee_due_date && diffDays(today, m.fee_due_date) <= 0;
    })
    .map((m) => ({
      id: m.id,
      name: m.name,
      pending: Math.max(0, m.monthly_fee - m.fees_paid),
      dueDate: m.fee_due_date!,
      daysOverdue: Math.max(0, diffDays(m.fee_due_date!, today)),
    }));

  return (
    <DashboardClient
      lang={lang}
      data={data}
      guestMeals={guestMeals}
      overdueStudents={overdueStudents}
    />
  );
}
