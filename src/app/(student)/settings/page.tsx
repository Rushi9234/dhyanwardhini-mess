import { cookies } from 'next/headers';
import { normalizeLang } from '@/lib/i18n';
import { requireStudent } from '@/server/session';
import { SettingsClient } from '@/components/student/SettingsClient';

export default async function SettingsPage() {
  const student = await requireStudent();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);

  return (
    <SettingsClient
      lang={lang}
      studentId={student.id}
      name={student.name}
      room={student.room}
      isAdmin={student.is_admin}
      feesPaid={student.fees_paid}
      feesPending={Math.max(0, student.monthly_fee - student.fees_paid)}
    />
  );
}
