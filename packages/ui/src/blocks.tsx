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
} from 'react';

/**
 * The title of the browser tab: «‹h1› · ‹class or student› | ‹app›». Parts left empty, or equal
 * to the one before, are left out; the name of the app always closes it.
 */
export function documentTitle(parts: readonly (string | null | undefined)[], app: string): string {
  const kept: string[] = [];
  for (const raw of parts) {
    const part = raw?.replace(/\s+/g, ' ').trim();
    if (part && part !== kept[kept.length - 1]) kept.push(part);
  }
  return kept.length > 0 ? `${kept.join(' · ')} | ${app}` : app;
}

/** The text a heading gives the tab: its `data-title` if it has one, else what it says. */
function headingText(h1: Element): string {
  return (h1.getAttribute('data-title') ?? h1.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Keeps `document.title` in step with the h1 of the page (WCAG 2.4.2): Next announces the title
 * after a change of page, so every page gets its own without writing it twice. A heading may carry
 * `data-title` (a shorter name) and sit inside `[data-title-context]` (the class, the student).
 * A heading marked `data-fallback` counts only while the page has none of its own.
 */
export function TitleFromHeading({ app }: { app: string }) {
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const h1 =
          document.querySelector('main h1:not([data-fallback])') ??
          document.querySelector('main h1') ??
          document.querySelector('h1');
        if (!h1) return;
        const context = h1.closest('[data-title-context]')?.getAttribute('data-title-context');
        const next = documentTitle([headingText(h1), context], app);
        if (document.title !== next) document.title = next;
      });
    };
    update();
    const observer = new MutationObserver(update);
    const watch = { childList: true, subtree: true, characterData: true };
    observer.observe(document.body, watch);
    // Next may write the title of its metadata after the page: the heading's name wins again.
    observer.observe(document.head, watch);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [app]);
  return null;
}

/** The head of every page: breadcrumbs, a sober title, the key numbers on the right. */
export function PageHead({
  crumbs,
  title,
  docTitle,
  subtitle,
  aside,
}: {
  crumbs?: ReactNode;
  title: ReactNode;
  /** The name in the browser tab when the title is not plain text (or should be shorter). */
  docTitle?: string;
  subtitle?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header>
      {crumbs ? <div className="crumbs">{crumbs}</div> : null}
      <div className="head">
        <div style={{ minWidth: 0 }}>
          <h1 className="title" data-title={docTitle}>
            {title}
          </h1>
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

/** HTTP statuses trying again cannot change: no permission, nothing there, signed out. */
const FINAL_STATUSES: readonly number[] = [401, 403, 404];

/** An error and, when trying again may help, «Riprova» (never for a missing permission). */
export function ErrorNote({
  error,
  retry,
  status,
}: {
  error: string;
  retry?: () => void;
  /** The HTTP status of the failure, when known: 401, 403 and 404 get no «Riprova». */
  status?: number | null;
}) {
  const retryable = retry && !(status && FINAL_STATUSES.includes(status));
  return (
    <div className="callout red" role="alert" style={{ marginTop: 16 }}>
      <div style={{ flex: 1 }}>{error}</div>
      {retryable ? (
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

/**
 * A page that is loading, failed, has nothing or may not be seen: always with its h1 (WCAG
 * 1.3.1), so the reader knows where they are whatever the state. With none of the states it shows
 * the children under the head.
 */
export function PageState({
  title,
  crumbs,
  subtitle,
  docTitle,
  loading,
  error,
  status,
  retry,
  empty,
  children,
}: {
  title: ReactNode;
  crumbs?: ReactNode;
  subtitle?: ReactNode;
  docTitle?: string;
  loading?: boolean;
  error?: string | null;
  status?: number | null;
  retry?: () => void;
  /** What is missing and what to do: shown instead of the children. */
  empty?: { title: string; children?: ReactNode } | null;
  children?: ReactNode;
}) {
  return (
    <>
      <PageHead crumbs={crumbs} title={title} docTitle={docTitle} subtitle={subtitle} />
      {error ? (
        <ErrorNote error={error} status={status} retry={retry} />
      ) : loading ? (
        <Loading />
      ) : empty ? (
        <Empty title={empty.title}>{empty.children}</Empty>
      ) : (
        children
      )}
    </>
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
