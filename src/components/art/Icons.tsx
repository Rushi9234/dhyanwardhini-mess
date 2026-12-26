const PATHS = {
  today: 'M3 11h18M5 11a7 7 0 0 0 14 0M9 21h6M9 3v4M15 3v4',
  leave: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15h6',
  month: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  overview: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  mark: 'M4 5h16v15H4zM8 12l3 3 5-6',
  members: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21q0-7 7-7t7 7M17 4a4 4 0 0 1 0 7M19 14q3 2 3 7',
  menu: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',
  ai: 'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM5 17l.9 2.1L8 20l-2.1.9L5 23l-.9-2.1L2 20l2.1-.9z',
} as const;

export type NavIconName = keyof typeof PATHS;

export function NavIcon({ name, className = 'w-[22px] h-[22px]' }: { name: NavIconName; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export function BellIcon({ className = 'w-[22px] h-[22px]' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4" />
    </svg>
  );
}

export function ExitIcon({ className = 'w-[22px] h-[22px]' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" />
    </svg>
  );
}
