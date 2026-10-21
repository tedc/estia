'use client';

import { useParams } from 'next/navigation';
import { useFamilyData } from '@/components/family';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { ASSESSMENT_KIND_LABELS, capitalize, longDate, todayIso } from '@/lib/format';

/** The next three weeks as a list by day: tests and homework due. Reads well on a phone. */
export default function FamilyAgendaPage() {
  const { sid } = useParams<{ sid: string }>();
  const { data, error, reload } = useFamilyData(sid, 21);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const today = todayIso();
  const agenda = data.agenda;
  const subject = (id: string) =>
    data.overview.averages.find((a) => a.subjectId === id)?.subjectName ??
    data.timetable?.entries.find((e) => e.subjectId === id)?.subjectName ??
    'Materia';
  const days = [
    ...new Set([
      ...(agenda?.assessments ?? []).filter((a) => !a.cancellation).map((a) => a.date),
      ...(agenda?.assignments ?? []).map((a) => a.dueOn),
    ]),
  ]
    .filter((d) => d >= today)
    .sort();
  return (
    <>
      <h1 className="title">Agenda</h1>
      {days.length === 0 ? (
        <Empty title="Niente in programma nelle prossime tre settimane." />
      ) : (
        days.map((d) => (
          <section key={d} className="block" aria-label={longDate(d)}>
            <div className="block-head">
              <h2>{capitalize(longDate(d))}</h2>
            </div>
            <ul className="plain todo-list">
              {(agenda?.assessments ?? [])
                .filter((a) => a.date === d && !a.cancellation)
                .map((a) => (
                  <li key={a.id} className="todo">
                    <span className="tag ink">{ASSESSMENT_KIND_LABELS[a.kind]}</span>
                    <div className="what">
                      {subject(a.subjectId)}
                      {a.description ? <small>{a.description}</small> : null}
                    </div>
                  </li>
                ))}
              {(agenda?.assignments ?? [])
                .filter((a) => a.dueOn === d)
                .map((a) => (
                  <li key={a.id} className="todo">
                    <span className="tag accent">Compiti</span>
                    <div className="what">
                      {subject(a.subjectId)}
                      <small>{a.text}</small>
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
