'use client';

import { XIcon } from '@phosphor-icons/react';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from 'react';
import { initials } from '@/lib/format';

/** The head of every page: breadcrumbs, a sober title, the key numbers on the right. */
export function PageHead({
  crumbs,
  title,
  subtitle,
  aside,
}: {
  crumbs?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header>
      {crumbs ? <div className="crumbs">{crumbs}</div> : null}
      <div className="head">
        <div style={{ minWidth: 0 }}>
          <h1 className="title">{title}</h1>
          {subtitle ? <p className="subtitle">{subtitle}</p> : null}
        </div>
        {aside}
      </div>
    </header>
  );
}

export function Stat({
  label,
  value,
  of,
  tone,
}: {
  label: string;
  value: ReactNode;
  of?: ReactNode;
  tone?: 'red' | 'amber' | 'green';
}) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className={`value${tone ? ` ${tone}-text` : ''}`}>
        {value}
        {of !== undefined ? <small> / {of}</small> : null}
      </div>
    </div>
  );
}

/** A section with a heading row; `id` links the heading for screen readers. */
export function Block({
  title,
  hint,
  action,
  children,
  className,
}: {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section className={`block${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      <div className="block-head">
        <h2 id={id}>{title}</h2>
        <div className="actions">
          {hint ? <span className="hint">{hint}</span> : null}
          {action}
        </div>
      </div>
      {children}
    </section>
  );
}

/** What is missing and what to do about it. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function ErrorNote({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="callout red" role="alert" style={{ marginTop: 16 }}>
      <div style={{ flex: 1 }}>{error}</div>
      {retry ? (
        <button type="button" className="btn small line" onClick={retry}>
          Riprova
        </button>
      ) : null}
    </div>
  );
}

/** The shape of a page still loading; the text is for screen readers. */
export function Loading({ text = 'Carico…', rows = 5 }: { text?: string; rows?: number }) {
  return (
    <div className="skeleton" role="status" aria-live="polite">
      <span className="sr-only">{text}</span>
      <div className="bone head" aria-hidden="true" />
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholders with no identity.
        <div key={i} className="bone row" aria-hidden="true" style={{ opacity: 1 - i * 0.14 }} />
      ))}
    </div>
  );
}

export function Avatar({ givenName, familyName }: { givenName: string; familyName: string }) {
  return (
    <span className="avatar" aria-hidden="true">
      {initials(givenName, familyName)}
    </span>
  );
}

/** A grade as the teacher wrote it, red when below the pass mark the API applies (6). */
export function GradeChip({
  written,
  value,
  cancelled,
  title,
}: {
  written: string;
  value: number;
  cancelled?: boolean;
  title?: string;
}) {
  return (
    <span className={`grade${cancelled ? ' void' : value < 6 ? ' low' : ''}`} title={title}>
      {written}
      {cancelled ? <span className="sr-only">, annullato</span> : null}
    </span>
  );
}

export function Meter({ ratio, tone }: { ratio: number; tone?: 'amber' | 'red' }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <div className={`meter${tone ? ` ${tone}` : ''}`} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Grades on a 1-10 line with the pass mark: shape of the trend at a glance. */
export function Dots({ values, width = 140 }: { values: number[]; width?: number }) {
  return (
    <span className="dots" aria-hidden="true" style={{ width }}>
      <span className="six" />
      {values.map((v, i) => (
        <i
          // biome-ignore lint/suspicious/noArrayIndexKey: positions are the identity here.
          key={i}
          className={v < 6 ? 'low' : undefined}
          style={{ left: `${((v - 1) / 9) * 100}%` }}
        />
      ))}
    </span>
  );
}

/**
 * A modal dialog: focus moves in, Esc and the scrim close it, Tab stays inside, focus returns
 * to where it was.
 */
export function Dialog({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([data-close]), [href]',
    );
    (first ?? box.current)?.focus();
    return () => previous?.focus();
  }, []);
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
    if (e.key !== 'Tab' || !box.current) return;
    const items = [
      ...box.current.querySelectorAll<HTMLElement>(
        'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => !el.hasAttribute('disabled'));
    const firstItem = items[0];
    const lastItem = items[items.length - 1];
    if (!firstItem || !lastItem) return;
    if (e.shiftKey && document.activeElement === firstItem) {
      e.preventDefault();
      lastItem.focus();
    } else if (!e.shiftKey && document.activeElement === lastItem) {
      e.preventDefault();
      firstItem.focus();
    }
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the scrim closes on click, Esc too.
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={onKeyDown}
    >
      <div
        ref={box}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        style={wide ? { width: 'min(760px, 100%)' } : undefined}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            className="btn ghost small icon"
            aria-label="Chiudi"
            data-close
            onClick={onClose}
          >
            <XIcon size={16} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const ICONS = {
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  check: 'M20 6 9 17l-5-5',
  trend: 'M3 17l6-6 4 4 8-8M14 7h7v7',
  calendar: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18',
  mail: 'M4 4h16v16H4zM22 6l-10 7L2 6',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  swap: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',
  alert:
    'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
} as const;

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/** A small choice among a few values, as pressed buttons inside a labelled fieldset. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="tabs" style={{ marginTop: 0 }}>
      <legend className="sr-only">{label}</legend>
      {options.map(([k, v]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>
          {v}
        </button>
      ))}
    </fieldset>
  );
}

/** A table that may scroll sideways: reachable and scrollable from the keyboard (WCAG 2.1.1). */
export function Scroll({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must take focus to scroll by keyboard.
    <div className="wrap" tabIndex={0} style={style}>
      {children}
    </div>
  );
}
