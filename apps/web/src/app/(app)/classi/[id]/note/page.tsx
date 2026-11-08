'use client';

import {
  DisciplinaryMeasureSchema,
  EnrollmentSchema,
  type Note,
  NoteSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { NoteDialog } from '@/components/register/side-panels';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Segmented } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  BODY_LABELS,
  byName,
  formatDate,
  MEASURE_KIND_LABELS,
  noteLabel,
  todayIso,
} from '@/lib/format';

/** Notes of the class and the disciplinary measures of its students. */
export default function ClassNotesPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, personName, me, can } = useSession();
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | 'disciplinary' | 'other'>('all');
  const [writing, setWriting] = useState(false);
  const [cancelling, setCancelling] = useState<Note | null>(null);
  const today = todayIso();

  const { data, error, reload } = useLoad(async () => {
    const [notes, enrollments] = await Promise.all([
      call(`/classes/${classId}/notes`, { schema: z.array(NoteSchema) }),
      call(`/classes/${classId}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
    ]);
    const measures = (
      await Promise.all(
        enrollments.map((e) =>
          call(`/students/${e.studentId}/disciplinary-measures`, {
            schema: z.array(DisciplinaryMeasureSchema),
          }).catch(() => []),
        ),
      )
    ).flat();
    return { notes, enrollments, measures };
  }, [call, classId, today]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const name = (id: string) => {
    const e = data.enrollments.find((x) => x.studentId === id);
    return e ? `${e.student.familyName} ${e.student.givenName}` : 'Studente';
  };
  const notes = [...data.notes]
    .filter((n) => filter === 'all' || n.countsAsDisciplinary === (filter === 'disciplinary'))
    .sort((a, b) => b.date.localeCompare(a.date));
  const students = data.enrollments
    .map((e) => ({
      id: e.studentId,
      givenName: e.student.givenName,
      familyName: e.student.familyName,
    }))
    .sort(byName);

  return (
    <div className="cols">
      <Block
        title="Note"
        className="wide"
        action={
          <>
            <Segmented
              label="Filtra le note"
              value={filter}
              onChange={setFilter}
              options={[
                ['all', 'Tutte'],
                ['disciplinary', 'Disciplinari'],
                ['other', 'Le altre'],
              ]}
            />
            <button type="button" className="btn small" onClick={() => setWriting(true)}>
              Scrivi una nota
            </button>
          </>
        }
      >
        {notes.length === 0 ? (
          <Empty title="Nessuna nota." />
        ) : (
          <div className="stack" style={{ marginTop: 12 }}>
            {notes.map((n) => (
              <div key={n.id} className={`note${n.countsAsDisciplinary ? ' red' : ''}`}>
                <p style={n.cancellation ? { textDecoration: 'line-through' } : undefined}>
                  {n.text}
                </p>
                <p className="label">
                  {formatDate(n.date)}, {noteLabel(n)},{' '}
                  {n.studentIds.length ? n.studentIds.map(name).join(', ') : 'tutta la classe'},{' '}
                  {personName(n.authorId)}
                  {n.visibleToFamily ? '' : ', non visibile alle famiglie'}
                  {n.cancellation ? `. Annullata: ${n.cancellation.reason}` : ''}
                  {!n.cancellation && (n.authorId === me.user.id || can.office) ? (
                    <>
                      {' '}
                      <button
                        type="button"
                        className="btn small ghost"
                        onClick={() => setCancelling(n)}
                      >
                        Annulla
                      </button>
                    </>
                  ) : null}
                </p>
              </div>
            ))}
          </div>
        )}
      </Block>
      <Block title="Provvedimenti disciplinari">
        {data.measures.length === 0 ? (
          <p className="empty">
            Nessun provvedimento. Li registra la segreteria o il coordinatore dalla scheda dello
            studente.
          </p>
        ) : (
          <div className="stack" style={{ marginTop: 12 }}>
            {data.measures.map((m) => (
              <div key={m.id} className="note red">
                <p style={m.cancellation ? { textDecoration: 'line-through' } : undefined}>
                  {MEASURE_KIND_LABELS[m.kind]}
                  {m.days ? ` di ${m.days} giorni` : ''}:{' '}
                  <Link href={`/studenti/${m.studentId}`}>{name(m.studentId)}</Link>
                </p>
                <p className="label">
                  {BODY_LABELS[m.body]} del {formatDate(m.decidedOn)}
                  {m.startsOn ? `, dal ${formatDate(m.startsOn)}` : ''}
                  {m.endsOn ? ` al ${formatDate(m.endsOn)}` : ''}. {m.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </Block>
      {writing ? (
        <NoteDialog
          classId={classId}
          date={today}
          students={students.map((s) => ({ id: s.id, name: `${s.familyName} ${s.givenName}` }))}
          onClose={() => setWriting(false)}
          onSaved={() => {
            setWriting(false);
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla la nota"
          hint="La nota resta nel registro barrata, con il motivo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(`/notes/${cancelling.id}/cancel`, { method: 'POST', body: { reason } }),
                'Nota annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </div>
  );
}
