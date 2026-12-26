import { type ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'warn' | 'ghost';
}

export function Button({
  variant = 'default',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] font-bold text-[16px] transition-all duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-60 disabled:cursor-default disabled:active:scale-100 border-0';
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    default: 'bg-[var(--steel)] text-[var(--ink)]',
    primary: 'bg-[var(--btn)] text-[var(--onbtn)]',
    warn: 'bg-[var(--redbg)] text-[var(--red)]',
    ghost: 'bg-transparent text-[var(--ink)]',
  };

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
