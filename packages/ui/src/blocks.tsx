'use client';

import {
  ArrowsLeftRightIcon,
  CalendarDotsIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PencilSimpleLineIcon,
  TrendDownIcon,
  UserIcon,
  WarningCircleIcon,
  XIcon,
} from '@phosphor-icons/react';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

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
  headingId,
}: {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /**
   * A fixed id for the heading, which then takes focus from code (`tabIndex=-1`): a link or a
   * button elsewhere can bring the keyboard here, as «Vai all’appello» does.
   */
  headingId?: string;
}) {
  const generated = useId();
  const id = headingId ?? generated;
  return (
    <section className={`block${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      <div className="block-head">
        <h2 id={id} tabIndex={headingId ? -1 : undefined}>
          {title}
        </h2>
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

export function Meter({ ratio, tone }: { ratio: number; tone?: 'amber' | 'red' }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <div className={`meter${tone ? ` ${tone}` : ''}`} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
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
    // A dialog opened over another (a confirmation over a list) keeps Tab to itself.
    e.stopPropagation();
    // Hidden parts (a form put aside while its summary is shown) never take focus: leaving
    // them in would let Tab out of the dialog.
    const items = [
      ...box.current.querySelectorAll<HTMLElement>(
        'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0);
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

/**
 * The confirmation of an act that cannot be undone (WCAG 3.3.4): it says what happens, that
 * there is no going back, and offers «Lascia com’è». Focus starts on «Lascia com’è», so an Invio
 * pressed by habit changes nothing; while the act runs the confirming button keeps the focus
 * but does nothing (`aria-disabled`), so a second press never repeats it.
 */
export function ConfirmDialog({
  title,
  children,
  confirm,
  cancel = 'Lascia com’è',
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  /** What happens, in plain words. */
  children: ReactNode;
  /** The text of the confirming button: the act itself («Approva il verbale»). */
  confirm: string;
  cancel?: string;
  danger?: boolean;
  /** Runs the act; the dialog stays open (and the button inert) until it ends. */
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  // A second press before the first re-renders still finds the act running.
  const running = useRef(false);
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="form">
        <div className="stack tight">{children}</div>
        <p className="label">Non si torna indietro.</p>
        <div className="actions">
          <button type="button" className="btn ghost" data-confirm-cancel onClick={onClose}>
            {cancel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'danger' : 'accent'}`}
            // Not `disabled`: a disabled button drops the focus to the page while the act runs.
            aria-disabled={busy || undefined}
            onClick={async () => {
              if (running.current) return;
              running.current = true;
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                running.current = false;
                setBusy(false);
              }
            }}
          >
            {confirm}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

const ICONS = {
  pen: PencilSimpleLineIcon,
  check: CheckCircleIcon,
  trend: TrendDownIcon,
  calendar: CalendarDotsIcon,
  mail: EnvelopeSimpleIcon,
  user: UserIcon,
  swap: ArrowsLeftRightIcon,
  alert: WarningCircleIcon,
  menu: ListIcon,
  search: MagnifyingGlassIcon,
} as const;

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} weight="duotone" aria-hidden="true" focusable="false" />;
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

/** Back, now, forward as one joined group: weeks of an agenda, days of the bookings. */
export function Stepper({
  unit,
  current,
  onPrevious,
  onNext,
  onCurrent,
  masculine = false,
}: {
  /** What a step moves: «Settimana», «Giorno». */
  unit: string;
  /** The label of the button back to now: «Questa settimana», «Oggi». */
  current: string;
  /** «successivo» for a masculine unit (Giorno); feminine by default (Settimana). */
  masculine?: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onCurrent: () => void;
}) {
  return (
    <fieldset className="stepper">
      <legend className="sr-only">{unit}</legend>
      <button type="button" aria-label={`${unit} precedente`} onClick={onPrevious}>
        <CaretLeftIcon size={15} weight="bold" aria-hidden="true" />
      </button>
      <button type="button" onClick={onCurrent}>
        {current}
      </button>
      <button
        type="button"
        aria-label={`${unit} ${masculine ? 'successivo' : 'successiva'}`}
        onClick={onNext}
      >
        <CaretRightIcon size={15} weight="bold" aria-hidden="true" />
      </button>
    </fieldset>
  );
}
