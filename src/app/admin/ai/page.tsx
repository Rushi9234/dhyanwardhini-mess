import { cookies } from 'next/headers';
import { normalizeLang } from '@/lib/i18n';
import { requireAdmin } from '@/server/session';
import { AiClient } from '@/components/admin/AiClient';

export default async function AdminAiPage() {
  const { student } = await requireAdmin();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);

  return <AiClient lang={lang} />;
}
