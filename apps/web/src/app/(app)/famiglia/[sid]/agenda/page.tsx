'use client';

import { AgendaSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { AssessmentPapers } from '@/components/assessment-papers';
import { useFamilyData } from '@/components/family';
import { useSession } from '@/components/session';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ASSESSMENT_KIND_LABELS,
  addDays,
  capitalize,
  formatDate,
  longDate,
  todayIso,
} from '@/lib/format';

/**
 * The papers of past tests are listed as far back as the agenda endpoint allows (a year, the
 * longest range it accepts): every paper shown this school year stays there. Not a choice of the
 * school, only the reach of one call; families cannot read the school years to start from the
 * first day of this one.
 */
const PAPER_LOOKBACK_DAYS = 365;

/** The next three weeks as a list by day: tests and homework due. Reads well on a phone. */
export default function FamilyAgendaPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const { data, error, reload } = useFamilyData(sid, 21);
  const classId = data?.overview.classGroupId ?? null;
  // The papers the teachers showed the class after their tests (PRV-1).
  const { data: past } = useLoad(
    () =>
      classId
        ? call(
            `/classes/${classId}/agenda?from=${addDays(todayIso(), -PAPER_LOOKBACK_DAYS)}&to=${todayIso()}`,
            { schema: AgendaSchema },
          ).catch(() => null)
        : Promise.resolve(null),
    [call, classId],
  );
  const papers = (past?.assessments ?? [])
    .filter((a) => a.papersReleasedAt && !a.cancellation)
    .reverse();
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
      {papers.length > 0 ? (
        <section className="block" aria-label="Prove delle verifiche">
          <div className="block-head">
            <h2>Prove delle verifiche</h2>
          </div>
          <ul className="plain">
            {papers.map((a) => (
              <li key={a.id} style={{ marginTop: 12 }}>
                <strong>
                  {ASSESSMENT_KIND_LABELS[a.kind]} di {subject(a.subjectId)}, {formatDate(a.date)}
                </strong>
                <AssessmentPapers assessment={a} manage={false} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
