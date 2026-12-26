import { type HTMLAttributes } from 'react';

export function Card({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <section
      className={`bg-[var(--card)] border border-[var(--line)] rounded-[16px] p-[18px] ${className}`}
      {...props}
    >
      {children}
    </section>
  );
}
