export function Steam({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g className="steam" fill="none" stroke="#fff" strokeWidth={7 * s} strokeLinecap="round" opacity=".85">
      {[-26, 0, 26].map((d, i) => (
        <path
          key={d}
          d={`M${x + d * s} ${y}q${-14 * s} ${-14 * s} 0 ${-28 * s}t0 ${-(26 - (i % 2) * 8) * s}`}
        />
      ))}
    </g>
  );
}

export function Handi({ gradId }: { gradId: string }) {
  return (
    <>
      <defs>
        <linearGradient id={gradId}>
          <stop stopColor="#e0784a" />
          <stop offset=".35" stopColor="#c95a30" />
          <stop offset="1" stopColor="#8a321d" />
        </linearGradient>
      </defs>
      <Steam x={265} y={92} />
      <path d="M192 118q-20 80 40 80h66q60 0 40-80z" fill={`url(#${gradId})`} />
      <path d="M206 130q-8 44 14 57" stroke="#ffc39c" strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M194 146q71 16 142 0" stroke="#7a2a18" strokeWidth="4" fill="none" />
      {[215, 240, 265, 290, 315].map((cx) => (
        <circle key={cx} cx={cx} cy={166} r={4} fill="#f9d27a" />
      ))}
      <rect x="178" y="106" width="174" height="17" rx="8.5" fill="#f0a071" />
      <path d="M196 106q69-24 138 0z" fill="#f3b52c" />
      <path d="M225 100l10-5m20 4l10-6m22 7l9-4" stroke="#c4221a" strokeWidth="4" strokeLinecap="round" />
      <path d="M300 104l38-62" stroke="#8a9296" strokeWidth="7" strokeLinecap="round" />
    </>
  );
}
