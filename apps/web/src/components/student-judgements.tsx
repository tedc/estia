'use client';

import { StudentJudgementsSchema } from '@registro/contracts';
import type { ReactNode } from 'react';
import { formatDate, GRADE_KIND_LABELS } from '@/lib/format';
import { useSession } from './session';
import { Block, Empty, ErrorNote, Loading, Scroll } from './ui';
import { useLoad } from './use-load';

/** The direction of a student's judgements, in words (never a mean: ORD-8). */
export const JUDGEMENT_DIRECTION_LABELS: Record<string, string> = {
  better: 'in miglioramento',
  worse: 'in calo',
  steady: 'stabile',
};

/** A judgement as a chip: the lowest of the scale stands out, a cancelled one is struck through. */
export function JudgementChip({
  judgement,
  low,
  cancelled,
  title,
}: {
  judgement: string;
  low?: boolean;
  cancelled?: boolean;
  title?: string;
}) {
  return (
    <span className={`grade${cancelled ? ' void' : low ? ' low' : ''}`} title={title}>
      {judgement}
      {cancelled ? <span className="sr-only">, annullato</span> : null}
    </span>
  );
}

/**
 * A student's judgements by subject, with how they go instead of an average, where the class
 * evaluates everyday tests with judgements (the primaria). Elsewhere it shows `otherwise`.
 */
export function StudentJudgements({
  studentId,
  otherwise,
  title = 'Andamento per materia',
}: {
  studentId: string;
  otherwise?: ReactNode;
  title?: string;
}) {
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    () => call(`/students/${studentId}/judgements`, { schema: StudentJudgementsSchema }),
    [call, studentId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  if (data.dailyEvaluation !== 'judgements' && data.subjects.length === 0)
    return <>{otherwise ?? null}</>;
  const size = data.scale.length;
  return (
    <>
      <Block
        title={title}
        hint="Le prove si valutano con i giudizi: non si fa la media, conta l’andamento. I giudizi annullati sono barrati."
      >
        {data.subjects.length === 0 ? (
          <Empty title="Ancora nessun giudizio." />
        ) : (
          <Scroll>
            <table className="table">
              <caption className="sr-only">Giudizi delle prove per materia</caption>
              <thead>
                <tr>
                  <th scope="col">Materia</th>
                  <th scope="col">Giudizi</th>
                  <th scope="col">Ultimo</th>
                  <th scope="col">Andamento</th>
                </tr>
              </thead>
              <tbody>
                {data.subjects.map((s) => (
                  <tr key={s.subjectId}>
                    <th scope="row">{s.subjectName}</th>
                    <td>
                      <div className="tags">
                        {s.judgements.map((j) => (
                          <JudgementChip
                            key={j.id}
                            judgement={j.judgement}
                            low={j.rank === j.scaleSize}
                            cancelled={Boolean(j.cancellation)}
                            title={`${formatDate(j.date)}, ${GRADE_KIND_LABELS[j.kind]?.toLowerCase()}${j.comment ? `: ${j.comment}` : ''}`}
                          />
                        ))}
                      </div>
                    </td>
                    <td>
                      <strong>{s.trend.latest ?? '—'}</strong>
                    </td>
                    <td>
                      {s.trend.direction ? JUDGEMENT_DIRECTION_LABELS[s.trend.direction] : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
        {size > 0 ? (
          <p className="label" style={{ marginTop: 10 }}>
            Scala: {data.scale.map((c) => c.judgement).join(', ')}.
          </p>
        ) : null}
      </Block>
      {otherwise && data.dailyEvaluation !== 'judgements' ? otherwise : null}
    </>
  );
}
