'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-auto border-0 rounded-[16px] bg-[var(--card)] text-[var(--ink)] p-5 w-[min(420px,calc(100vw-32px))] backdrop:bg-[#1d0e10a8] shadow-xl"
    >
      {title && <h2 className="mb-3">{title}</h2>}
      {children}
    </dialog>
  );
}
