import { cookies } from 'next/headers';
import { isYmd } from '@/lib/dates';
import { normalizeLang } from '@/lib/i18n';
import { getDashboardData } from '@/server/reports';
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

  const data = await getDashboardData(selectedDate, daysRange);

  return <DashboardClient lang={lang} data={data} />;
}
