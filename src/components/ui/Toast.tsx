'use client';

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface ToastState {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
}

interface ToastContextValue {
  showToast: (
    message: string,
    options?: { undoLabel?: string; onUndo?: () => void | Promise<void> }
  ) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);

  const showToast = useCallback(
    (
      message: string,
      options?: { undoLabel?: string; onUndo?: () => void | Promise<void> }
    ) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const id = ++idRef.current;
      setToast({
        id,
        message,
        undoLabel: options?.undoLabel,
        onUndo: options?.onUndo,
      });
      timerRef.current = setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 4500);
    },
    []
  );

  const handleUndo = async () => {
    const action = toast?.onUndo;
    setToast(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (action) await action();
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[84px] min-[900px]:bottom-6 z-50 flex items-center gap-3 w-max max-w-[calc(100vw-32px)] bg-[#2a0f12] text-white border border-[#7d5a5d] rounded-[12px] py-2 pl-4 pr-2 shadow-lg"
        >
          <span className="text-[15px]">{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={handleUndo}
              className="min-h-[44px] px-3 py-1.5 rounded-[10px] font-bold bg-[#f9bc15] text-[#2a0f12] cursor-pointer shrink-0"
            >
              {toast.undoLabel ?? 'Undo'}
            </button>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
