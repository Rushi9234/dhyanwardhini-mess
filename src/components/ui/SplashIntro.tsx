'use client';

import { useEffect, useState } from 'react';
import { Logo } from '@/components/art/Logo';
import { MESS_CONFIG } from '@/lib/mess-config';

export function SplashIntro() {
  const [phase, setPhase] = useState<'show' | 'hiding' | 'gone'>('gone');

  useEffect(() => {
    try {
      if (sessionStorage.getItem('mess_intro_seen')) return;
      sessionStorage.setItem('mess_intro_seen', '1');
    } catch {
      return;
    }

    const showTimer = setTimeout(() => setPhase('show'), 0);
    const hideTimer = setTimeout(() => setPhase('hiding'), 1750);
    const goneTimer = setTimeout(() => setPhase('gone'), 2350);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      clearTimeout(goneTimer);
    };
  }, []);

  if (phase === 'gone') return null;

  const words = [
    MESS_CONFIG.name.toUpperCase(),
    MESS_CONFIG.subtitle.toUpperCase(),
  ];
  let charIndex = 0;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-50 grid place-items-center p-6 transition-all duration-500 ${
        phase === 'hiding' ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #ffcf40 0%, #f9bc15 48%, #d99906 100%)',
        color: '#2a0f12',
      }}
    >
      <div className="text-center grid gap-3.5 place-items-center max-w-full">
        <div className="animate-[logoPop_0.75s_cubic-bezier(0.22,1.25,0.36,1)_both]">
          <Logo className="w-[88px] h-[88px] drop-shadow-lg" />
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 font-[family-name:var(--font-baloo)] font-bold text-[clamp(24px,5vw,42px)] tracking-wide">
          {words.map((word) => (
            <span key={word} className="inline-flex whitespace-nowrap">
              {[...word].map((ch, idx) => {
                const delay = `${(0.18 + charIndex++ * 0.04).toFixed(2)}s`;
                return (
                  <span
                    key={`${word}-${idx}`}
                    className="inline-block opacity-0 animate-[letterIn_0.4s_cubic-bezier(0.22,1,0.36,1)_forwards]"
                    style={{ animationDelay: delay }}
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
          ))}
        </div>
        <div
          className="opacity-0 animate-[letterIn_0.45s_ease_forwards] text-[14px] font-bold tracking-[2px] text-[#6b1c32] uppercase"
          style={{ animationDelay: '0.95s' }}
        >
          {MESS_CONFIG.tagline}
        </div>
      </div>
    </div>
  );
}
