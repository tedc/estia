import type { ConsentForm } from '@registro/contracts';
import { PrintPage, PrintSheet } from '@/components/print-sheet';
import { formatDate } from '@/lib/format';

export interface SlipStudent {
  requestId: string;
  givenName: string;
  familyName: string;
  className: string | null;
}

/** The lines for the signatures under a slip: two when the form needs both parents. */
export function slipSignatureLines(allGuardians: boolean): string[] {
  return allGuardians
    ? [
        'Firma del primo genitore o di chi esercita la responsabilità genitoriale',
        'Firma del secondo genitore o di chi esercita la responsabilità genitoriale',
      ]
    : [
        'Firma del genitore o di chi esercita la responsabilità genitoriale (o dello studente maggiorenne)',
      ];
}

/**
 * The form to print with a slip (tagliando) for each student still without an answer (HYB-2):
 * one A4 page each, the text of the form, then the slip to cut and hand back with the student's
 * name and class, «accetto / non accetto» and the signatures. A student who answered in the
 * register gets no page: on paper signs only who has not.
 */
export function ConsentSlips({
  school,
  form,
  students,
  printedAt,
}: {
  school: string | null;
  form: Pick<ConsentForm, 'title' | 'body' | 'deadline' | 'allGuardians'>;
  students: readonly SlipStudent[];
  printedAt?: string;
}) {
  const lines = slipSignatureLines(form.allGuardians ?? false);
  return (
    <PrintSheet>
      {students.map((s) => (
        <PrintPage
          key={s.requestId}
          school={school}
          title={form.title}
          subtitle={form.deadline ? `Da restituire entro il ${formatDate(form.deadline)}` : null}
          printedAt={printedAt}
          intro={
            <>
              <div className="doc">
                {form.body.split('\n').map((p, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs of a fixed text.
                  <p key={i}>{p}</p>
                ))}
              </div>
              <p className="print-cut">Tagliando da ritagliare e restituire a scuola</p>
            </>
          }
          columns={['Studente', 'Classe', 'Risposta']}
          rows={[
            {
              key: s.requestId,
              cells: [
                `${s.familyName} ${s.givenName}`,
                s.className ?? '—',
                '☐ accetto     ☐ non accetto',
              ],
            },
          ]}
          signature={false}
        >
          <p className="print-sign">Data ____________________</p>
          {lines.map((line) => (
            <p key={line} className="print-sign">
              {line}
              <br />
              ________________________________________
            </p>
          ))}
        </PrintPage>
      ))}
    </PrintSheet>
  );
}
