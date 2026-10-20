'use client';

/** Announced to screen readers when it changes. */
export function Message({ kind, text }: { kind: 'error' | 'ok'; text: string | null }) {
  return (
    <div aria-live="polite">
      {text ? (
        <p className={`message ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
          {text}
        </p>
      ) : null}
    </div>
  );
}
