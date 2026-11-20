'use client';

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

type ToastState = { kind: 'ok' | 'error'; text: string; at: number } | null;

/** The message to show for any failure: the API's own (an Error carries it), or a generic one. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Operazione non riuscita.';
}

export interface Toaster {
  ok: (text: string) => void;
  error: (error: unknown) => void;
  /**
   * Runs an action, says how it went, and returns whether it succeeded. Errors keep the API's
   * message, which tells what to do.
   */
  run: (action: () => Promise<unknown>, done: string) => Promise<boolean>;
}

const ToastContext = createContext<Toaster | null>(null);

export function useToast(): Toaster {
  const toaster = useContext(ToastContext);
  if (!toaster) throw new Error('useToast outside ToastProvider');
  return toaster;
}

/** One short message at a time, read out by screen readers; errors stay longer. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const ok = useCallback((text: string) => setToast({ kind: 'ok', text, at: Date.now() }), []);
  const error = useCallback(
    (e: unknown) => setToast({ kind: 'error', text: messageOf(e), at: Date.now() }),
    [],
  );
  const run = useCallback(
    async (action: () => Promise<unknown>, done: string) => {
      try {
        await action();
        ok(done);
        return true;
      } catch (e) {
        error(e);
        return false;
      }
    },
    [ok, error],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.kind === 'ok' ? 2600 : 7000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={{ ok, error, run }}>
      {children}
      <div className="toast-area" aria-live="polite">
        {toast ? (
          <p
            key={toast.at}
            className={`toast${toast.kind === 'error' ? ' error' : ''}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
          >
            {toast.text}
          </p>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
