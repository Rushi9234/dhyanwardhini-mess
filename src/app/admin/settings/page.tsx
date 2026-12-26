import { cookies } from 'next/headers';
import { normalizeLang } from '@/lib/i18n';
import { getAdminSettings } from '@/server/menu';
import { requireAdmin } from '@/server/session';
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';

export default async function AdminSettingsPage() {
  const { student } = await requireAdmin();
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);
  const settings = await getAdminSettings();

  return (
    <AdminSettingsClient
      lang={lang}
      initialLunchDeadline={settings.lunchDeadline}
      initialDinnerDeadline={settings.dinnerDeadline}
    />
  );
}
