'use client';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex bg-[var(--steel)] rounded-[10px] p-[3px] gap-1"
    >
      {options.map((opt) => {
        const pressed = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(opt.value)}
            className={`flex-1 min-h-[44px] px-3 py-1.5 rounded-[8px] font-bold text-[15px] cursor-pointer transition-colors ${
              pressed
                ? 'bg-[var(--btn)] text-[var(--onbtn)]'
                : 'bg-transparent text-[var(--ink)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
