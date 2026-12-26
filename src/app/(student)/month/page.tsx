import { cookies } from 'next/headers';
import { normalizeLang } from '@/lib/i18n';
import { getStudentMonthData } from '@/server/attendance';
import { requireStudent } from '@/server/session';
import { MonthClient } from '@/components/student/MonthClient';

export default async function MonthPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const student = await requireStudent();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const params = await searchParams;
  const rawOffset = Number(params.m ?? '0');
  const monthOffset = Number.isFinite(rawOffset)
    ? Math.max(-24, Math.min(12, Math.trunc(rawOffset)))
    : 0;

  const data = await getStudentMonthData(student, monthOffset);

  return (
    <MonthClient
      lang={lang}
      monthOffset={data.monthOffset}
      labelDate={data.labelDate}
      leadingEmpty={data.leadingEmpty}
      days={data.days}
      presentCount={data.presentCount}
      absentCount={data.absentCount}
    />
  );
}
