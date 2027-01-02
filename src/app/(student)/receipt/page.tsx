import { cookies } from 'next/headers';
import { ReceiptView } from '@/components/ui/ReceiptView';
import { istToday } from '@/lib/dates';
import { normalizeLang } from '@/lib/i18n';
import { listStudentGuestMeals } from '@/server/guest-meals';
import { requireStudent } from '@/server/session';

export default async function StudentReceiptPage() {
  const student = await requireStudent();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const guestMeals = await listStudentGuestMeals(student.id);
  const today = istToday();

  return (
    <ReceiptView
      lang={lang}
      backHref="/settings"
      receiptNo={`RCP-${today.replaceAll('-', '')}-${student.id}`}
      today={today}
      student={student}
      guestMeals={guestMeals}
    />
  );
}
