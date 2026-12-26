import { cookies } from 'next/headers';
import { normalizeLang } from '@/lib/i18n';
import { getNextStudentIdPreview, listActiveMembers } from '@/server/members';
import { requireAdmin } from '@/server/session';
import { MembersClient } from '@/components/admin/MembersClient';

export default async function AdminMembersPage() {
  const { student } = await requireAdmin();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);

  const [members, nextIdPreview] = await Promise.all([
    listActiveMembers(),
    getNextStudentIdPreview(),
  ]);

  return (
    <MembersClient
      lang={lang}
      members={members}
      nextIdPreview={nextIdPreview}
    />
  );
}
