import { cookies } from 'next/headers';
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

  return <TodayClient lang={lang} firstName={firstName} initialData={data} />;
}
