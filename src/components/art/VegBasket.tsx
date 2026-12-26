export function VegBasket({ className = 'w-[220px] shrink-0 hidden sm:block' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 300 150" aria-hidden="true">
      <path
        d="M176 74q-4-46 22-58M186 72q10-40 34-40M168 74q-18-30-10-48"
        stroke="#4f7d2a"
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="200" cy="18" r="13" fill="#6f9a35" />
      <circle cx="222" cy="33" r="13" fill="#7fae3f" />
      <circle cx="158" cy="27" r="12" fill="#6f9a35" />
      <path d="M70 82q-14-44 18-50 34-2 34 44z" fill="#5b2a6e" />
      <path d="M84 34q4-14 16-12" stroke="#4f7d2a" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M80 48q-4 12 0 22" stroke="#a274b5" strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="136" cy="66" r="25" fill="#d9331f" />
      <path d="M126 43l10 6 10-6-5 9h-10z" fill="#4f7d2a" />
      <path d="M122 58q3-7 9-8" stroke="#ff9a86" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M196 84l52-44q14 6 8 18l-36 32z" fill="#f08a24" />
      <path d="M212 74l8 7m6-18l8 7" stroke="#c9640f" strokeWidth="3" />
      <path d="M40 76h216l-22 60q-2 6-10 6H72q-8 0-10-6z" fill="#c98a4a" />
      <path d="M34 72h228v14H34z" fill="#a9692e" />
      <path
        d="M58 100h180M66 118h164M90 88l10 52M130 88l4 52M170 88l-4 52M210 88l-10 52"
        stroke="#8a5122"
        strokeWidth="4"
      />
    </svg>
  );
}
