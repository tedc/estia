'use client';

import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { clockOf, dateOfInstant, formatDate } from '@/lib/format';

/**
 * The printable sheet of a hybrid flow (HYB-1: every act is done in the register or on paper, the
 * school chooses which forms it uses). A sheet is one or more A4 pages, each with the school's
 * name, a title, the date, a table with an optional «Firma» column and a footer with when it was
 * printed. A row already done in the register says so in the box («firmato nel registro il …»),
 * so on paper signs only who has not. Hidden on screen; `printSheet()` prints only the sheet.
 *
 * ```tsx
 * <PrintSheet>
 *   <PrintPage school={school.schoolName} title="Circolare n. 12" date="2026-11-08"
 *     columns={['Destinatario']} signature rows={[{ key, cells: [name], signed: null }]} />
 * </PrintSheet>
 * ```
 */
export function PrintSheet({
  children,
  printedAt,
}: {
  children: ReactNode;
  /** When the sheet is printed (an ISO instant), for tests; absent: taken when printing starts. */
  printedAt?: string;
}) {
  const [printing, setPrinting] = useState<string | null>(null);
  useEffect(() => {
    setPrinting(new Date().toISOString());
    // flushSync: the footer must show the new time before the browser takes the page to print.
    return watchPrintTime(window, (at) => flushSync(() => setPrinting(at)));
  }, []);
  return (
    <PrintedAt.Provider value={printedAt ?? printing}>
      <div className="print-sheet" lang="it">
        {children}
      </div>
    </PrintedAt.Provider>
  );
}

/** When the sheet is printed: set by `PrintSheet`, null before it is on screen. */
const PrintedAt = createContext<string | null>(null);

/**
 * Calls `onPrint` with the time every time printing starts (`beforeprint`: `printSheet()` and
 * Ctrl+P alike), so the footer says when the sheet was printed, not when the page was loaded.
 * Returns the function that stops listening.
 */
export function watchPrintTime(
  target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  onPrint: (at: string) => void,
  now: () => string = () => new Date().toISOString(),
): () => void {
  const listener = () => onPrint(now());
  target.addEventListener('beforeprint', listener);
  return () => target.removeEventListener('beforeprint', listener);
}

export interface PrintRow {
  key: string;
  /** One cell per column, in the order of `columns`. */
  cells: ReactNode[];
  /**
   * What the «Firma» box says when the act is already done (`signedInRegisterText`, or the flow's
   * own words); null or absent: the box is empty, to sign on paper.
   */
  signed?: string | null;
}

export interface PrintPageProps {
  /** The school's name, at the top of the page; absent: no heading line. */
  school?: string | null;
  title: string;
  /** The day the sheet is about (YYYY-MM-DD), under the title; absent: none. */
  date?: string | null;
  /** A line under the title (the plesso, the class, the number of the circular). */
  subtitle?: string | null;
  columns: readonly string[];
  rows: readonly PrintRow[];
  /** Keep the «Firma» column: false when the school uses only the register (a plain list). */
  signature?: boolean;
  /** The heading of the signature column, «Firma» unless the flow says otherwise. */
  signatureLabel?: string;
  /** What the page says when there are no rows. */
  empty?: string;
  /** When the sheet is printed, in the footer (an ISO instant); absent: the one of `PrintSheet`. */
  printedAt?: string;
  /** Above the table: the text of the act the sheet is for (a form, a circular). */
  intro?: ReactNode;
  /** Below the table: notes, lists, the lines for the signature of who is responsible. */
  children?: ReactNode;
}

/** «firmato nel registro il 08/11/2026»: a row already signed in the register. */
export function signedInRegisterText(at: string): string {
  return `firmato nel registro il ${formatDate(dateOfInstant(at))}`;
}

/** «Stampato il 08/11/2026 alle 10:05»: the footer of every page. */
export function printedText(at: string): string {
  return `Stampato il ${formatDate(dateOfInstant(at))} alle ${clockOf(at)}`;
}

/** One A4 page of a printable sheet. */
export function PrintPage({
  school,
  title,
  date,
  subtitle,
  columns,
  rows,
  signature = true,
  signatureLabel = 'Firma',
  empty = 'Nessuna riga.',
  printedAt,
  intro,
  children,
}: PrintPageProps) {
  const sheetPrintedAt = useContext(PrintedAt);
  const printed = printedAt ?? sheetPrintedAt;
  return (
    <section className="print-page">
      <header className="print-head">
        {school ? <p className="print-school">{school}</p> : null}
        <h2>{title}</h2>
        {date || subtitle ? (
          <p className="print-sub">
            {[date ? formatDate(date) : null, subtitle].filter(Boolean).join(' · ')}
          </p>
        ) : null}
      </header>
      {intro}
      {rows.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
              {signature ? <th scope="col">{signatureLabel}</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                {r.cells.map((cell, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the cells follow the columns.
                  <td key={i}>{cell}</td>
                ))}
                {signature ? <td className="signature">{r.signed ?? ''}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {children}
      <footer className="print-foot">{printed ? printedText(printed) : null}</footer>
    </section>
  );
}

/** Prints only the sheet (`body.printing-sheet`), then the page is back as it was. */
export function printSheet() {
  document.body.classList.add('printing-sheet');
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-sheet'), {
    once: true,
  });
  window.print();
}
