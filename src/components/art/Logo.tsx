export function Logo({ className = "w-10 h-10 shrink-0" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="#6b1c32" />
      <path d="M24 7q9 10 0 20q-9-10 0-20z" fill="#f9bc15" />
      <path d="M24 15q4 6 0 11q-4-5 0-11z" fill="#fff" />
      <path d="M8 27h32q-3 13-16 13T8 27z" fill="#fff3d0" />
      <path d="M13 32q11 5 22 0" stroke="#c4221a" strokeWidth="2.5" fill="none" />
    </svg>
  );
}
