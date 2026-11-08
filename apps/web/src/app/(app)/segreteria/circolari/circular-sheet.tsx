'use client';

import { type CircularSheet, CircularSheetSchema } from '@registro/contracts';
import { useEffect, useRef } from 'react';
import { PrintPage, PrintSheet, printSheet, signedInRegisterText } from '@/components/print-sheet';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { useLoad } from '@/components/use-load';
import {
  ADHESION_CHOICE_LABELS,
  ADHESION_KIND_LABELS,
  dateOfInstant,
  formatDate,
} from '@/lib/format';

/** «firmato sul foglio il 08/11/2026»: a row already recorded from a previous sheet. */
export function signedOnPaperText(at: string): string {
  return `firmato sul foglio il ${formatDate(dateOfInstant(at))}`;
}

/**
 * The sheet of a circular (HYB-3): the text, then the recipients by name with the columns the
 * school's choice asks for. A row acknowledged in the register is marked and does not sign; an
 * adhesion declared in the register says so, never what (who strikes is reserved). An empty box
 * for each choice: the person ticks one.
 */
export function CircularSheetPages({
  sheet,
  school,
  printedAt,
}: {
  sheet: CircularSheet;
  school: string;
  printedAt?: string;
}) {
  const title = sheet.number ? `Circolare n. ${sheet.number}: ${sheet.title}` : sheet.title;
  const deadlines = [
    sheet.ackDueOn ? `Presa visione entro il ${formatDate(sheet.ackDueOn)}` : null,
    sheet.adhesion && sheet.choices.length
      ? `${ADHESION_KIND_LABELS[sheet.adhesion.kind] ?? 'Adesione'}${sheet.adhesion.dueOn ? `: dichiarazione entro il ${formatDate(sheet.adhesion.dueOn)}` : ''}`
      : null,
  ].filter(Boolean);
  return (
    <PrintPage
      school={school}
      title={title}
      date={dateOfInstant(sheet.publishedAt)}
      subtitle={deadlines.join(' · ') || null}
      intro={<div className="doc">{sheet.body}</div>}
      columns={['Destinatario', ...sheet.choices.map((c) => ADHESION_CHOICE_LABELS[c] ?? c)]}
      rows={sheet.rows.map((r) => ({
        key: r.userId,
        cells: [
          r.displayName,
          // An empty box to tick; the column heading says which choice it is.
          ...sheet.choices.map((c, i) =>
            r.answeredInRegister ? (
              i === 0 ? (
                'dichiarata nel registro'
              ) : (
                ''
              )
            ) : (
              <span key={c} aria-hidden="true">
                ☐
              </span>
            ),
          ),
        ],
        signed: r.readAt
          ? signedInRegisterText(r.readAt)
          : r.paperAt
            ? signedOnPaperText(r.paperAt)
            : null,
      }))}
      signature={sheet.signature}
      signatureLabel="Firma per presa visione"
      empty="Nessun destinatario."
      printedAt={printedAt}
    />
  );
}

/**
 * Loads the sheet of a circular and prints it once it is there; rendered at the level of the
 * page (the print rules keep only `.print-sheet` among the children of the main area). Mounted
 * again (a new `key`) to print again.
 */
export function CircularSheetPrint({ id }: { id: string }) {
  const { call, school } = useSession();
  const toast = useToast();
  const { data, error } = useLoad(
    () => call(`/communications/${id}/sheet`, { schema: CircularSheetSchema }),
    [call, id],
  );
  useEffect(() => {
    if (error) toast.error(error);
  }, [error, toast]);
  const printed = useRef(false);
  useEffect(() => {
    if (!data || printed.current) return;
    // After the sheet is in the page.
    const timer = window.setTimeout(() => {
      printed.current = true;
      printSheet();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [data]);
  if (!data) return null;
  return (
    <PrintSheet>
      <CircularSheetPages sheet={data} school={school.schoolName} />
    </PrintSheet>
  );
}
