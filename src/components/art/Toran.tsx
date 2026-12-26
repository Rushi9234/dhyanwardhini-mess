import { useId } from 'react';

const DOTS: [number, number][] = [
  [0, 5],
  [16, 11],
  [32, 15],
  [48, 17],
  [64, 15],
  [80, 11],
  [96, 5],
];

export function Toran({ className = 'block w-full' }: { className?: string }) {
  const id = useId();
  const patternId = `toran-${id.replace(/:/g, '')}`;
  return (
    <svg className={className} height="34" width="100%" aria-hidden="true">
      <defs>
        <pattern id={patternId} width="96" height="34" patternUnits="userSpaceOnUse">
          <path d="M0 4q48 26 96 0" stroke="#8a321d" strokeWidth="2" fill="none" />
          {DOTS.map(([x, y], i) => (
            <g key={`${x}-${y}`}>
              <circle cx={x} cy={y} r="8" fill={i % 2 ? '#e85d1a' : '#fff3d0'} />
              <circle cx={x} cy={y} r="3.5" fill={i % 2 ? '#ffa24d' : '#f3b52c'} />
            </g>
          ))}
          <path d="M0 12q-7 10 0 21q7-11 0-21M96 12q-7 10 0 21q7-11 0-21" fill="#4f7d2a" />
        </pattern>
      </defs>
      <rect width="100%" height="34" fill={`url(#${patternId})`} />
    </svg>
  );
}
