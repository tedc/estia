'use client';

import { useEffect } from 'react';

export type ToastState = { kind: 'ok' | 'error'; text: string } | null;

/** One short confirmation at a time, read out by screen readers; errors stay until replaced. */
export function Toast({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  useEffect(() => {
    if (toast?.kind !== 'ok') return;
    const timer = setTimeout(onDone, 2500);
    return () => clearTimeout(timer);
  }, [toast, onDone]);
  return (
    <div aria-live="polite">
      {toast ? (
        <p
          className={`toast${toast.kind === 'error' ? ' error' : ''}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
        >
          {toast.text}
        </p>
      ) : null}
    </div>
  );
}
