import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { ReceiptView } from '@/components/ui/ReceiptView';
import { istToday } from '@/lib/dates';
import { normalizeLang } from '@/lib/i18n';
import { listStudentGuestMeals } from '@/server/guest-meals';
import { listActiveMembers } from '@/server/members';
import { requireAdmin } from '@/server/session';

export default async function AdminReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const studentId = Number(id);
  if (!Number.isInteger(studentId) || studentId < 0) notFound();

  const members = await listActiveMembers();
  const student = members.find((m) => m.id === studentId);
  if (!student) notFound();

  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value);
  const guestMeals = await listStudentGuestMeals(student.id);
  const today = istToday();

  return (
    <ReceiptView
      lang={lang}
      backHref="/admin"
      receiptNo={`RCP-${today.replaceAll('-', '')}-${student.id}`}
      today={today}
      student={student}
      guestMeals={guestMeals}
    />
  );
}
