'use client';

import { XIcon } from '@phosphor-icons/react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

type ToastState = { kind: 'ok' | 'error'; text: string; at: number } | null;

/** How long a message that went well stays, unless the pointer or the focus is on it. */
export const OK_TOAST_MS = 2600;

/** The message to show for any failure: the API's own (an Error carries it), or a generic one. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Operazione non riuscita.';
}

/**
 * The text of an error, said of what it concerns: «Voto di Verdi Giulia, orale del 12/11: Voto
 * non valido.», so that a person knows which cell or row to fix.
 */
export function errorText(error: unknown, what?: string): string {
  const message = messageOf(error);
  return what ? `${what}: ${message}` : message;
}

export interface RunOptions {
  /** What the action concerns (a student, a column): it opens the error message. */
  what?: string;
  /**
   * A message that says what to fix, when the page knows better than the API's generic one
   * («Esiste già una classe 3ª Z in questo anno»); `undefined` keeps the API's.
   */
  explain?: (error: unknown) => string | undefined;
  /** Called with the error too, to mark the field it concerns (`aria-invalid`). */
  onError?: (error: unknown, message: string) => void;
}

export interface Toaster {
  ok: (text: string) => void;
  error: (error: unknown, what?: string) => void;
  /**
   * Runs an action, says how it went, and returns whether it succeeded. Errors keep the API's
   * message, which tells what to do, opened by `options.what` when given.
   */
  run: (action: () => Promise<unknown>, done: string, options?: RunOptions) => Promise<boolean>;
  /** Closes the message on screen. */
  dismiss: () => void;
}

const ToastContext = createContext<Toaster | null>(null);

export function useToast(): Toaster {
  const toaster = useContext(ToastContext);
  if (!toaster) throw new Error('useToast outside ToastProvider');
  return toaster;
}

/**
 * One short message at a time, read out by screen readers: a `role=status` for what went well,
 * a `role=alert` for errors, both always on the page and never nested. What went well goes away
 * after a while, but waits while the pointer or the focus is on it; an error stays until the
 * person closes it, with «Chiudi» or Esc (WCAG 2.2.1).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const [held, setHeld] = useState(false);
  const ok = useCallback((text: string) => setToast({ kind: 'ok', text, at: Date.now() }), []);
  const error = useCallback(
    (e: unknown, what?: string) =>
      setToast({ kind: 'error', text: errorText(e, what), at: Date.now() }),
    [],
  );
  const dismiss = useCallback(() => setToast(null), []);
  const run = useCallback(
    async (action: () => Promise<unknown>, done: string, options?: RunOptions) => {
      try {
        await action();
        ok(done);
        return true;
      } catch (e) {
        const explained = options?.explain?.(e);
        error(explained ? new Error(explained) : e, options?.what);
        options?.onError?.(e, messageOf(e));
        return false;
      }
    },
    [ok, error],
  );

  useEffect(() => {
    if (!toast || toast.kind === 'error' || held) return;
    const timer = setTimeout(() => setToast(null), OK_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, held]);

  // Esc closes an error, unless a dialog or a list took it first.
  useEffect(() => {
    if (toast?.kind !== 'error') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setToast(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toast]);

  const value = useMemo(() => ({ ok, error, run, dismiss }), [ok, error, run, dismiss]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastArea toast={toast} onClose={dismiss} onHold={setHeld} />
    </ToastContext.Provider>
  );
}

/** The two live regions and the message on screen; exported for the markup test. */
export function ToastArea({
  toast,
  onClose,
  onHold,
}: {
  toast: ToastState;
  onClose: () => void;
  onHold: (held: boolean) => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  // Held while the pointer or the focus is on it: two reasons, either keeps the message.
  const hover = useRef(false);
  const focus = useRef(false);
  // Where focus was before it came to «Chiudi il messaggio»: it goes back there when the
  // message goes, not to the top of the page (WCAG 2.4.3).
  const from = useRef<HTMLElement | null>(null);
  const hold = () => onHold(hover.current || focus.current);
  useEffect(() => {
    if (toast) return;
    // The button is gone without a blur event: nothing holds an empty area.
    if (focus.current && from.current?.isConnected) from.current.focus();
    hover.current = false;
    focus.current = false;
    from.current = null;
    onHold(false);
  }, [toast, onHold]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hovering only holds the message.
    <div
      ref={area}
      className="toast-area"
      onMouseEnter={() => {
        hover.current = true;
        hold();
      }}
      onMouseLeave={() => {
        hover.current = false;
        hold();
      }}
      onFocus={(e) => {
        if (!focus.current && e.relatedTarget instanceof HTMLElement)
          from.current = area.current?.contains(e.relatedTarget) ? null : e.relatedTarget;
        focus.current = true;
        hold();
      }}
      onBlur={(e) => {
        if (e.relatedTarget instanceof Node && area.current?.contains(e.relatedTarget)) return;
        focus.current = false;
        from.current = null;
        hold();
      }}
    >
      <div className={toast ? `toast${toast.kind === 'error' ? ' error' : ''}` : 'toast-idle'}>
        <p role="status" className="toast-text">
          {toast?.kind === 'ok' ? <span key={toast.at}>{toast.text}</span> : null}
        </p>
        <p role="alert" className="toast-text">
          {toast?.kind === 'error' ? <span key={toast.at}>{toast.text}</span> : null}
        </p>
        {toast ? (
          <button
            type="button"
            className="toast-close"
            aria-label="Chiudi il messaggio"
            onClick={onClose}
          >
            <XIcon size={14} weight="bold" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
