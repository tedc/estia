'use client';

import { EyeIcon } from '@phosphor-icons/react';
import {
  DisciplinaryMeasureSchema,
  DisciplineAcknowledgementsSchema,
  type Note,
} from '@registro/contracts';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { useLoad } from '@/components/use-load';
import { formatDate, MEASURE_KIND_LABELS, noteLabel } from '@/lib/format';

/**
 * What the school asks the family to take notice of in the register (HYB-8): a disciplinary
 * measure, the «visto» of a note. Where the school uses only paper, nothing is asked here.
 * For a guardian, or the student of age: the API decides.
 */
export function DisciplineNotices({ studentId, notes }: { studentId: string; notes: Note[] }) {
  const { call } = useSession();
  const toast = useToast();
  const { data, reload } = useLoad(async () => {
    const [acks, measures] = await Promise.all([
      call(`/students/${studentId}/discipline-acknowledgements`, {
        schema: DisciplineAcknowledgementsSchema,
      }),
      call(`/students/${studentId}/disciplinary-measures`, {
        schema: z.array(DisciplinaryMeasureSchema),
      }),
    ]);
    return { acks, measures };
  }, [call, studentId]);
  if (!data) return null;
  const measures = data.measures.filter(
    (m) =>
      !m.cancellation &&
      data.acks.measures.find((a) => a.measureId === m.id)?.progress.askInRegister,
  );
  const toSee = notes.filter(
    (n) => data.acks.notes.find((a) => a.noteId === n.id)?.progress.askInRegister,
  );
  if (measures.length + toSee.length === 0) return null;

  async function confirm(path: string, body: unknown, done: string) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) void reload();
  }

  return (
    <section aria-labelledby="discipline-notices" style={{ marginTop: 20 }}>
      <h2 id="discipline-notices" className="label" style={{ fontWeight: 600, marginBottom: 8 }}>
        Da prendere visione
      </h2>
      {measures.map((m) => (
        <div key={m.id} className="card alert">
          <strong>
            Provvedimento disciplinare: {MEASURE_KIND_LABELS[m.kind]?.toLowerCase()}
            {m.days ? ` di ${m.days} giorni` : ''}
          </strong>
          <div className="label" style={{ color: 'inherit' }}>
            Deciso il {formatDate(m.decidedOn)}
            {m.startsOn ? `, dal ${formatDate(m.startsOn)}` : ''}
            {m.endsOn ? ` al ${formatDate(m.endsOn)}` : ''}
          </div>
          <p style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{m.description}</p>
          <button
            type="button"
            className="btn small accent"
            style={{ marginTop: 8 }}
            onClick={() =>
              void confirm(
                `/disciplinary-measures/${m.id}/acknowledgement`,
                {},
                'Presa visione registrata',
              )
            }
          >
            <EyeIcon aria-hidden="true" /> Confermo la presa visione
          </button>
          <p className="label" style={{ marginTop: 6 }}>
            La scuola registra il giorno e l’ora. Resta possibile il ricorso all’organo di garanzia.
          </p>
        </div>
      ))}
      {toSee.map((n) => (
        <div key={n.id} className="card">
          <div className="label">
            {noteLabel(n)}, {formatDate(n.date)}
          </div>
          <p style={{ marginTop: 4 }}>{n.text}</p>
          <button
            type="button"
            className="btn small accent"
            style={{ marginTop: 8 }}
            aria-label={`Visto: nota del ${formatDate(n.date)}`}
            onClick={() =>
              void confirm(`/notes/${n.id}/acknowledgement`, { studentId }, 'Visto registrato')
            }
          >
            <EyeIcon aria-hidden="true" /> Visto
          </button>
        </div>
      ))}
    </section>
  );
}
