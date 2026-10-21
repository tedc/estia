'use client';

import { StudentSupportSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, hours, SUPPORT_KIND_LABELS, SUPPORT_OUTCOME_LABELS } from '@/lib/format';

/** The recovery courses, help desks and enrichment the student attends, with presence and outcome. */
export default function FamilySupportPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    () => call(`/students/${sid}/support-courses`, { schema: z.array(StudentSupportSchema) }),
    [call, sid],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  return (
    <>
      <h1 className="title">Corsi e sportelli</h1>
      {data.length === 0 ? (
        <Empty title="Nessun corso.">
          I corsi di recupero, gli sportelli e il potenziamento compaiono qui dopo l’iscrizione.
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }}>
          {data.map((c) => (
            <li key={c.enrollmentId} className="todo">
              <div className="what">
                {c.title}
                <small>
                  {SUPPORT_KIND_LABELS[c.kind]}, dal {formatDate(c.startsOn)} al{' '}
                  {formatDate(c.endsOn)}. Presente a {c.attendance.attended} incontri su{' '}
                  {c.attendance.sessions} ({hours(c.attendance.attendedMinutes)})
                  {c.outcomeNote ? `. ${c.outcomeNote}` : ''}
                </small>
              </div>
              {c.outcome ? (
                <span
                  className={`tag ${c.outcome === 'recovered' ? 'green' : c.outcome === 'not_recovered' ? 'red' : 'amber'}`}
                >
                  {SUPPORT_OUTCOME_LABELS[c.outcome]}
                </span>
              ) : (
                <span className="tag">In corso</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
