import { cookies } from 'next/headers';
import { istToday, isYmd } from '@/lib/dates';
import { normalizeLang } from '@/lib/i18n';
import { getMarkGridData } from '@/server/reports';
import { requireAdmin } from '@/server/session';
import { MarkClient } from '@/components/admin/MarkClient';

export default async function AdminMarkPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}) {
  const { student } = await requireAdmin();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const params = await searchParams;
  const date = params.d && isYmd(params.d) ? params.d : istToday();

  const grid = await getMarkGridData(date);

  return (
    <MarkClient
      lang={lang}
      date={date}
      students={grid.students}
      lunchAbsentIds={grid.lunchAbsentIds}
      dinnerAbsentIds={grid.dinnerAbsentIds}
    />
  );
}
