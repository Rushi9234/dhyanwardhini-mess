import { cookies } from 'next/headers';
import { istToday, isYmd } from '@/lib/dates';
import { normalizeLang } from '@/lib/i18n';
import { getMenuAndClosures } from '@/server/menu';
import { requireAdmin } from '@/server/session';
import { MenuClient } from '@/components/admin/MenuClient';

export default async function AdminMenuPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}) {
  const { student } = await requireAdmin();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const today = istToday();
  const params = await searchParams;
  const date = params.d && isYmd(params.d) ? params.d : today;

  const data = await getMenuAndClosures(date);

  return (
    <MenuClient
      key={date}
      lang={lang}
      today={today}
      date={date}
      initialLunch={data.lunch}
      initialDinner={data.dinner}
      lunchClosed={data.lunchClosed}
      dinnerClosed={data.dinnerClosed}
    />
  );
}
