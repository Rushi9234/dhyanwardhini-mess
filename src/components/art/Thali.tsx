import { useId } from 'react';

function Bowl({ a, b, c, d }: { a: number; b: number; c: string; d: string }) {
  return (
    <>
      <circle cx={a} cy={b + 3} r="27" fill="#0002" />
      <circle cx={a} cy={b} r="27" fill="#f8f9f9" stroke="#a9b0b3" strokeWidth="2" />
      <circle cx={a} cy={b} r="21" fill="#cbd1d3" />
      <g className="food">
        <circle cx={a} cy={b} r="21" fill={c} />
        <path d={`M${a - 13} ${b - 6}q8-10 20-6`} stroke="#fff8" strokeWidth="3" fill="none" strokeLinecap="round" />
        {[
          [-7, 5],
          [6, 8],
          [8, -4],
          [-1, -1],
        ].map(([p, q]) => (
          <circle key={`${p}-${q}`} cx={a + p} cy={b + q} r="3" fill={d} />
        ))}
      </g>
    </>
  );
}

const ROTI_SPOTS: [number, number][] = [
  [72, 134],
  [96, 128],
  [88, 150],
  [104, 148],
  [78, 158],
  [90, 138],
];

export function Thali({
  meal,
  empty = false,
  ariaLabel,
  className = 'w-full max-w-[230px] mx-auto block',
}: {
  meal: 'lunch' | 'dinner';
  empty?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const id = useId();
  const gradId = `thali-${id.replace(/:/g, '')}`;
  const isLunch = meal === 'lunch';

  return (
    <svg
      viewBox="0 0 220 216"
      role="img"
      aria-label={ariaLabel ?? (empty ? 'Empty plate' : 'Full thali')}
      className={`${className} ${empty ? 'gone' : ''}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fafbfb" />
          <stop offset="1" stopColor="#b9c0c3" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="116" rx="103" ry="100" fill="#0002" />
      <circle cx="110" cy="106" r="102" fill={`url(#${gradId})`} stroke="#98a0a4" strokeWidth="2" />
      <circle cx="110" cy="106" r="89" fill="#dfe3e4" stroke="#b4bbbe" />
      <Bowl a={53} b={85} c={isLunch ? '#eeb021' : '#a63a1c'} d={isLunch ? '#c4221a' : '#e8a33a'} />
      <Bowl a={110} b={54} c={isLunch ? '#6f9a35' : '#8d5526'} d={isLunch ? '#f1d9a0' : '#e9cfa2'} />
      <Bowl a={167} b={85} c="#fbf6e8" d="#89a94b" />
      <g className="food">
        <circle cx="82" cy="146" r="35" fill="#d9a45c" />
        <circle cx="87" cy="142" r="34" fill="#efc583" />
        {ROTI_SPOTS.map(([a, b], i) => (
          <ellipse key={`${a}-${b}`} cx={a} cy={b} rx={4 + (i % 3)} ry={3 + (i % 2)} fill="#a9692e" />
        ))}
        {isLunch ? (
          <>
            <path d="M116 163q6-42 33-40 25 2 27 28-14 26-38 27-18 0-22-15z" fill="#fffdf4" stroke="#ddd5bd" />
            <path
              d="M130 146l6 3m8-13l5 4m4 11l7-1m-23 12l6 2m14-22l5 4"
              stroke="#cfc5a6"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <circle cx="149" cy="149" r="27" fill="#f0b53b" />
            <path d="M129 143q18-18 38 0M130 156q20 14 38-2" stroke="#fbdc8d" strokeWidth="4" fill="none" />
            <circle cx="144" cy="148" r="4" fill="#c4221a" />
            <circle cx="158" cy="152" r="3" fill="#6f9a35" />
          </>
        )}
      </g>
    </svg>
  );
}
