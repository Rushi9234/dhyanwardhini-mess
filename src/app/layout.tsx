import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Baloo_2, Mukta } from 'next/font/google';
import { ToastProvider } from '@/components/ui/Toast';
import { SplashIntro } from '@/components/ui/SplashIntro';
import { normalizeLang } from '@/lib/i18n';
import { MESS_CONFIG } from '@/lib/mess-config';
import './globals.css';

const baloo = Baloo_2({
  subsets: ['latin', 'devanagari'],
  weight: ['600', '700'],
  variable: '--font-baloo',
  display: 'swap',
});

const mukta = Mukta({
  subsets: ['latin', 'devanagari'],
  weight: ['400', '500', '700'],
  variable: '--font-mukta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: `${MESS_CONFIG.name} ${MESS_CONFIG.subtitle}`,
  description: `Hostel mess attendance for ${MESS_CONFIG.name} ${MESS_CONFIG.subtitle}`,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const lang = normalizeLang(cookieStore.get('lang')?.value);

  return (
    <html lang={lang} className={`${baloo.variable} ${mukta.variable}`}>
      <body>
        <SplashIntro />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
