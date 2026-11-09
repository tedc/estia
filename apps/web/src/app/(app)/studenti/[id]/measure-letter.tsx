import type { ActChannel, DisciplinaryMeasure } from '@registro/contracts';
import { PrintPage, PrintSheet } from '@/components/print-sheet';
import { BODY_LABELS, clockOf, dateOfInstant, formatDate, MEASURE_KIND_LABELS } from '@/lib/format';

/** Where the letter tells the family to present an appeal, as the school takes them. */
export function appealWhereText(appeal: ActChannel): string {
  if (appeal === 'paper') return 'in segreteria, su carta o via PEC';
  if (appeal === 'register') return 'nel registro elettronico';
  return 'nel registro elettronico, oppure in segreteria su carta o via PEC';
}

/**
 * The printable letter of a disciplinary measure (HYB-8), with its receipt of delivery for the
 * guardian to sign: one A4 page, on the blocks of HYB-1. A notice already taken in the register
 * is written on the receipt.
 */
export function MeasureLetter({
  school,
  measure,
  appeal,
  studentName,
  className,
  seenAt,
  printedAt,
}: {
  school: string | null;
  measure: DisciplinaryMeasure;
  appeal: ActChannel;
  studentName: string;
  className: string | null;
  /** When the family took notice in the register; null = not yet. */
  seenAt: string | null;
  printedAt?: string;
}) {
  return (
    <PrintSheet>
      <PrintPage
        school={school}
        title="Comunicazione di provvedimento disciplinare"
        date={measure.decidedOn}
        subtitle={[studentName, className].filter(Boolean).join(', ')}
        columns={['Provvedimento', 'Organo', 'Periodo']}
        rows={[
          {
            key: measure.id,
            cells: [
              `${MEASURE_KIND_LABELS[measure.kind]}${measure.days ? ` di ${measure.days} giorni` : ''}`,
              `${BODY_LABELS[measure.body]} del ${formatDate(measure.decidedOn)}`,
              measure.startsOn
                ? `dal ${formatDate(measure.startsOn)}${measure.endsOn ? ` al ${formatDate(measure.endsOn)}` : ''}`
                : '—',
            ],
          },
        ]}
        signature={false}
        printedAt={printedAt}
      >
        <p style={{ whiteSpace: 'pre-wrap', marginTop: 12 }}>{measure.description}</p>
        <p style={{ marginTop: 12 }}>
          Contro il provvedimento la famiglia, o lo studente maggiorenne, può presentare ricorso
          all’organo di garanzia della scuola nei termini del regolamento di istituto,{' '}
          {appealWhereText(appeal)}.
        </p>
        <h3 style={{ marginTop: 24 }}>Ricevuta di consegna</h3>
        {seenAt ? (
          <p>
            Presa visione nel registro il {formatDate(dateOfInstant(seenAt))} alle {clockOf(seenAt)}
            .
          </p>
        ) : null}
        <p>
          Il/la sottoscritto/a ______________________________, genitore o tutore di {studentName},
          dichiara di aver ricevuto la presente comunicazione il ____/____/________.
        </p>
        <p style={{ marginTop: 24 }}>Firma ______________________________</p>
      </PrintPage>
    </PrintSheet>
  );
}
