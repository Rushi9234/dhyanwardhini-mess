import { cookies } from 'next/headers';
import { normalizeLang } from '@/lib/i18n';
import { getStudentLeaveData } from '@/server/attendance';
import { requireStudent } from '@/server/session';
import { LeaveClient } from '@/components/student/LeaveClient';

export default async function LeavePage() {
  const student = await requireStudent();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const data = await getStudentLeaveData(student);

  return <LeaveClient lang={lang} today={data.today} items={data.items} />;
}
