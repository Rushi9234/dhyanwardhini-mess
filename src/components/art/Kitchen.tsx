import { useId } from 'react';
import { Handi, Steam } from './HandiPart';

function Jar({ x, c, t }: { x: number; c: string; t: number }) {
  return (
    <>
      <rect x={x} y={158} width="50" height="64" rx="8" fill="#fff" />
      <rect x={x + 4} y={t} width="42" height={218 - t} rx="5" fill={c} />
      <rect x={x + 2} y={146} width="46" height="15" rx="4" fill="#c4221a" />
      <path d={`M${x + 10} 172v36`} stroke="#fff9" strokeWidth="4" strokeLinecap="round" />
    </>
  );
}

export function Kitchen({ className }: { className?: string }) {
  const id = useId();
  const cleanId = id.replace(/:/g, '');
  const handiGrad = `kh-${cleanId}`;
  const steelGrad = `ks-${cleanId}`;

  return (
    <svg className={className} viewBox="0 0 560 252" aria-hidden="true">
      <defs>
        <linearGradient id={steelGrad}>
          <stop stopColor="#fdfdfd" />
          <stop offset="1" stopColor="#aab2b6" />
        </linearGradient>
      </defs>
      <path d="M20 16h520" stroke="#6b1c32" strokeWidth="6" strokeLinecap="round" />
      <g strokeLinecap="round" fill="none">
        <path d="M70 16v52" stroke="#7f888c" strokeWidth="6" />
        <path d="M50 70q20 34 40 0z" fill="#d5dadd" stroke="#7f888c" strokeWidth="3" />
        <path d="M130 16v48" stroke="#7f888c" strokeWidth="6" />
        <circle cx="130" cy="82" r="19" fill="#d5dadd" stroke="#7f888c" strokeWidth="3" />
        <path d="M122 77h.1M131 74h.1M139 80h.1M125 88h.1M135 89h.1" stroke="#6b1c32" strokeWidth="5" />
        <path d="M432 16v36" stroke="#2a0f12" strokeWidth="8" />
        <circle cx="432" cy="80" r="29" fill="#45262a" />
        <circle cx="432" cy="80" r="22" fill="#5d3439" />
        <path d="M505 16v44" stroke="#a9692e" strokeWidth="7" />
        <ellipse cx="505" cy="72" rx="12" ry="17" fill="#c98a4a" />
      </g>
      <circle cx="118" cy="172" r="50" fill={`url(#${steelGrad})`} stroke="#8d9599" strokeWidth="2" />
      <circle cx="118" cy="172" r="39" fill="#dfe3e4" />
      <Jar x={22} c="#f3a712" t={176} />
      <Jar x={80} c="#c4221a" t={186} />
      <rect x="176" y="202" width="178" height="20" rx="5" fill="#2a0f12" />
      <path d="M225 203q6-12 10 0q6-16 12 0q8-14 14 0q8-18 14 0q6-12 12 0z" fill="#ff6a1f" />
      <Handi gradId={handiGrad} />
      <path d="M392 222V122q0-20 38-20t38 20v100" fill="none" stroke="#7f888c" strokeWidth="7" />
      <path d="M400 124q30-20 60 0z" fill="#eef0f1" />
      {[124, 157, 190].map((y) => (
        <g key={y}>
          <rect x="396" y={y} width="68" height="32" rx="6" fill={`url(#${steelGrad})`} stroke="#8d9599" strokeWidth="2" />
          <path d={`M405 ${y + 8}h22`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
      <Steam x={515} y={158} s={0.5} />
      <path d="M492 168h46l-6 54h-34z" fill="#fff" />
      <path d="M494 180h42l-5 38h-32z" fill="#b5652b" />
      <path d="M494 180h42l-1 8h-40z" fill="#d99a63" />
      <rect y="222" width="560" height="30" fill="#6b1c32" />
      <rect y="222" width="560" height="6" fill="#93304c" />
    </svg>
  );
}
