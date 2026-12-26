'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/art/Logo';
import { NavIcon, BellIcon, ExitIcon, type NavIconName } from '@/components/art/Icons';
import { LanguageSwitcher } from './LanguageSwitcher';
import { t, type Lang } from '@/lib/i18n';
import { MESS_CONFIG } from '@/lib/mess-config';

export interface NavItem {
  href: string;
  labelKey: string;
  icon: NavIconName;
}

export const STUDENT_NAV: NavItem[] = [
  { href: '/', labelKey: 'Today', icon: 'today' },
  { href: '/leave', labelKey: 'Leave', icon: 'leave' },
  { href: '/month', labelKey: 'My month', icon: 'month' },
  { href: '/settings', labelKey: 'Settings', icon: 'settings' },
];

export const ADMIN_NAV: NavItem[] = [
  { href: '/admin', labelKey: 'Overview', icon: 'overview' },
  { href: '/admin/ai', labelKey: 'AI', icon: 'ai' },
  { href: '/admin/mark', labelKey: 'Mark', icon: 'mark' },
  { href: '/admin/members', labelKey: 'Members', icon: 'members' },
  { href: '/admin/menu', labelKey: 'Menu', icon: 'menu' },
  { href: '/admin/settings', labelKey: 'Settings', icon: 'settings' },
];

export function TopBar({
  lang,
  mode,
  unreadNotices = 0,
  onOpenNotices,
  onLeaveAdmin,
  showNav = true,
  children,
}: {
  lang: Lang;
  mode: 'auth' | 'student' | 'admin';
  unreadNotices?: number;
  onOpenNotices?: () => void;
  onLeaveAdmin?: () => void;
  showNav?: boolean;
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const navItems = mode === 'admin' ? ADMIN_NAV : STUDENT_NAV;

  return (
    <header className="bg-[var(--sun)] text-[var(--on)]">
      <div className="max-w-[1200px] mx-auto px-4 py-3 flex items-center justify-between gap-2.5 flex-wrap">
        <Link href={mode === 'admin' ? '/admin' : mode === 'student' ? '/' : '/login'} className="flex items-center gap-[9px] leading-[1.05] no-underline text-inherit">
          <Logo className="w-10 h-10 shrink-0" />
          <span className="font-[family-name:var(--font-baloo)] font-bold text-[20px]">
            <span>{MESS_CONFIG.name}</span>
            <small className="block font-[family-name:var(--font-mukta)] font-medium text-[14px] leading-[1.1]">
              {t(lang, mode === 'admin' ? 'Mess admin' : 'Mess')}
            </small>
          </span>
        </Link>

        {showNav && mode !== 'auth' && (
          <nav className="hidden min-[900px]:flex gap-1" aria-label="Main navigation">
            {navItems.map((item) => {
              const active =
                item.href === '/' || item.href === '/admin'
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-[10px] font-bold text-[16px] no-underline transition-colors ${
                    active
                      ? 'bg-[#2a0f12] text-white'
                      : 'bg-transparent text-[var(--on)] hover:bg-[#2a0f1218]'
                  }`}
                >
                  {t(lang, item.labelKey)}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <LanguageSwitcher lang={lang} />

          {mode === 'student' && onOpenNotices && (
            <button
              type="button"
              onClick={onOpenNotices}
              aria-label={t(lang, 'Notices')}
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-2.5 rounded-[10px] bg-[#2a0f1218] text-[var(--on)] cursor-pointer"
            >
              <BellIcon />
              {unreadNotices > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[var(--red)] text-white text-[12px] font-bold flex items-center justify-center">
                  {unreadNotices}
                </span>
              )}
            </button>
          )}

          {mode === 'admin' && onLeaveAdmin && (
            <button
              type="button"
              onClick={onLeaveAdmin}
              title={t(lang, 'Leave admin')}
              aria-label={t(lang, 'Leave admin')}
              className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-[10px] bg-[#2a0f1218] text-[var(--on)] font-bold cursor-pointer"
            >
              <span className="hidden sm:inline">{t(lang, 'Leave admin')}</span>
              <ExitIcon />
            </button>
          )}
        </div>
      </div>

      {children}
    </header>
  );
}

export function BottomNav({
  lang,
  mode,
}: {
  lang: Lang;
  mode: 'student' | 'admin';
}) {
  const pathname = usePathname();
  const navItems = mode === 'admin' ? ADMIN_NAV : STUDENT_NAV;

  return (
    <nav
      aria-label="Mobile navigation"
      className="min-[900px]:hidden sticky bottom-0 z-30 flex gap-1 bg-[var(--card)] border-t border-[var(--line)] px-1.5 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))]"
    >
      {navItems.map((item) => {
        const active =
          item.href === '/' || item.href === '/admin'
            ? pathname === item.href
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex-1 min-h-[44px] py-1.5 px-0.5 rounded-[10px] no-underline grid place-items-center gap-[1px] text-[13px] font-bold transition-colors ${
              active
                ? 'bg-[var(--sun)] text-[var(--on)]'
                : 'bg-transparent text-[var(--soft)]'
            }`}
          >
            <NavIcon name={item.icon} />
            <span className="truncate max-w-full">{t(lang, item.labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
