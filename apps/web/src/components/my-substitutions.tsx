'use client';

import { SubstitutionSchema } from '@registro/contracts';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { useLoad } from '@/components/use-load';
import { addDays, formatDate, ordinal, todayIso } from '@/lib/format';

/**
 * The substitutions the presidenza gave me, today and in the next days, first in my day (SUB-1):
 * «Presa visione» tells the presidenza I know, so nobody has to call me. Where the school takes
 * the notice only on the paper sheet (SUB-7) the register does not ask it: the sheet does.
 */
export function MySubstitutions() {
  const { call, className, subjectName, personName } = useSession();
  const toast = useToast();
  const today = todayIso();
  const { data, reload } = useLoad(
    () =>
      call(`/me/substitutions?from=${today}&to=${addDays(today, 6)}`, {
        schema: z.array(SubstitutionSchema),
      }),
    [call, today],
  );
  const standing = (data ?? []).filter((s) => !s.cancellation);
  if (standing.length === 0) return null;

  async function acknowledge(id: string) {
    if (
      await toast.run(() => call(`/substitutions/${id}/seen`, { method: 'POST' }), 'Presa visione')
    )
      void reload();
  }

  return (
    <section className="callout accent" aria-label="Le tue supplenze" style={{ marginTop: 16 }}>
      <strong>Le tue supplenze</strong>
      <ul className="plain todo-list">
        {standing.map((s) => (
          <li key={s.id} className="todo">
            <strong style={{ minWidth: 110 }}>
              {s.date === today ? 'Oggi' : formatDate(s.date)}, {ordinal(s.slot)}
            </strong>
            <div className="what">
              {className(s.classGroupId)}, {subjectName(s.subjectId)}
              <small>Al posto di {personName(s.absentTeacherId)}</small>
            </div>
            {s.progress.seen ? (
              <span className="tag green">
                {s.progress.seen === 'paper' ? 'Vista sul foglio' : 'Vista'}
              </span>
            ) : !s.progress.askAcknowledgement ? (
              <span className="tag">Firma sul foglio in portineria</span>
            ) : (
              <button
                type="button"
                className="btn small accent"
                aria-label={`Presa visione della supplenza ${s.date === today ? 'di oggi' : `del ${formatDate(s.date)}`}, ${ordinal(s.slot)} ora in ${className(s.classGroupId)}`}
                onClick={() => void acknowledge(s.id)}
              >
                Presa visione
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
