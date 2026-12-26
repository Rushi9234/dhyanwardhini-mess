export function Suitcase({ className = 'w-[220px] shrink-0 hidden sm:block' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 260 150" aria-hidden="true">
      <circle cx="205" cy="42" r="26" fill="#f9bc15" />
      <path d="M0 128q50-60 96-28 40-54 92-6 36-20 72 34z" fill="#6b1c32" opacity=".25" />
      <path d="M108 40v-14q0-8 8-8h34q8 0 8 8v14" fill="none" stroke="#2a0f12" strokeWidth="7" />
      <rect x="72" y="38" width="122" height="92" rx="14" fill="#c4221a" />
      <path d="M98 38v92M168 38v92" stroke="#8e1711" strokeWidth="9" />
      <rect x="82" y="48" width="8" height="50" rx="4" fill="#ff8a7c" />
      <circle cx="133" cy="84" r="17" fill="#f9bc15" />
      <path d="M125 84l6 6 11-13" stroke="#2a0f12" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect y="130" width="260" height="6" rx="3" fill="#6b1c32" />
    </svg>
  );
}
