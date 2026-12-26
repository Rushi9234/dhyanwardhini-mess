import { cookies } from 'next/headers';
import { TopBar } from '@/components/ui/NavShell';
import { Toran } from '@/components/art/Toran';
import { normalizeLang } from '@/lib/i18n';
import { requireStudent } from '@/server/session';
import { ChangePinForm } from './ChangePinForm';

export default async function ChangePinPage() {
  const student = await requireStudent({ allowMustChangePin: true });
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value ?? student.lang);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <TopBar lang={lang} mode="auth" showNav={false}>
        <Toran />
      </TopBar>
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 py-8 flex items-start justify-center">
        <ChangePinForm lang={lang} mustChangePin={student.must_change_pin} />
      </main>
    </div>
  );
}
