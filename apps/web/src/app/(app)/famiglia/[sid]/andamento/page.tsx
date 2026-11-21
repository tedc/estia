'use client';

import { useParams } from 'next/navigation';
import { useFamilyData } from '@/components/family';
import { useSession } from '@/components/session';
import { StudentGrades } from '@/components/student-grades';
import { StudentJudgements } from '@/components/student-judgements';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { formatDate, noteLabel } from '@/lib/format';

/** Grades by subject with the trend, and the notes the school made visible. */
export default function FamilyProgressPage() {
  const { sid } = useParams<{ sid: string }>();
  const { personName } = useSession();
  const { data, error, reload } = useFamilyData(sid, 1);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const notes = data.overview.notes.filter((n) => !n.cancellation);
  return (
    <>
      <h1 className="title">Andamento</h1>
      <StudentJudgements
        studentId={sid}
        title="Per materia"
        otherwise={<StudentGrades overview={data.overview} title="Per materia" />}
      />
      <Block title="Note">
        {notes.length === 0 ? (
          <p className="empty">Nessuna nota.</p>
        ) : (
          <div className="stack" style={{ marginTop: 12 }}>
            {notes.map((n) => (
              <div key={n.id} className={`note${n.countsAsDisciplinary ? ' red' : ''}`}>
                <p>{n.text}</p>
                <p className="label">
                  {noteLabel(n)}, {formatDate(n.date)},{' '}
                  {personName(n.authorId) === 'Docente' ? 'dal docente' : personName(n.authorId)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Block>
    </>
  );
}
