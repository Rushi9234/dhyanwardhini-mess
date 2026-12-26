import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { TopBar } from '@/components/ui/NavShell';
import { Toran } from '@/components/art/Toran';
import { Kitchen } from '@/components/art/Kitchen';
import { Thali } from '@/components/art/Thali';
import { normalizeLang, t } from '@/lib/i18n';
import { isSupabaseConfigured } from '@/server/db';
import { getDemoDb } from '@/server/demo-store';
import { getStudentSession } from '@/server/session';
import { LoginForm } from './LoginForm';

export default async function LoginPage() {
  const existing = await getStudentSession();
  if (existing) {
    redirect(existing.must_change_pin ? '/change-pin' : '/');
  }

  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value);
  const isDemo = !isSupabaseConfigured();
  const demoInitialized = isDemo ? getDemoDb().initialized : true;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <TopBar lang={lang} mode="auth" showNav={false}>
        <Toran />
      </TopBar>

      <div className="lh">
        <Kitchen />
      </div>

      <main className="flex-1 w-full max-w-[940px] mx-auto px-4 pt-3 pb-10 grid grid-cols-1 min-[900px]:grid-cols-2 gap-6 items-center">
        <div className="hidden min-[900px]:block">
          <Thali
            meal="lunch"
            ariaLabel={t(lang, 'Full thali')}
            className="w-full max-w-[330px] mx-auto block"
          />
        </div>
        <LoginForm lang={lang} isDemo={isDemo} demoInitialized={demoInitialized} />
      </main>
    </div>
  );
}
