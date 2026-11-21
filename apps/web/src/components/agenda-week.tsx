'use client';

import type { Agenda } from '@registro/contracts';
import { useId } from 'react';
import { Scroll } from '@/components/ui';
import { ASSESSMENT_KIND_LABELS, addDays, shortDate, todayIso, WEEKDAYS } from '@/lib/format';

export interface AgendaSource {
  agenda: Agenda;
  /** Shown when several classes share the week. */
  label?: string;
}

/**
 * A school week, Monday to Friday (Saturday when used): assessments in black, homework due in
 * blue, on the day they are due. Conflicts are the API's to find (`POST /assessments/check`).
 *
 * Each day is a region with its own heading and its own list (A11Y-11): a screen reader, or
 * the page read without styles, finds every event inside its day, «Niente in programma» when
 * there is nothing, and «oggi» written. The grid on screen looks as before.
 */
export function AgendaWeek({
  monday,
  sources,
  subjectName,
  highlight,
  headingLevel = 3,
}: {
  monday: string;
  sources: AgendaSource[];
  subjectName: (id: string) => string;
  highlight?: string | null;
  /** 2 when the week sits right under the page title, 3 inside a block. */
  headingLevel?: 2 | 3;
}) {
  const id = useId();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const today = todayIso();
  const saturdayUsed = sources.some(
    (s) =>
      s.agenda.assessments.some((a) => a.date === addDays(monday, 5)) ||
      s.agenda.assignments.some((a) => a.dueOn === addDays(monday, 5)),
  );
  const days = Array.from({ length: saturdayUsed ? 6 : 5 }, (_, i) => addDays(monday, i));
  return (
    <Scroll style={{ marginTop: 12 }}>
      <div
        className="agenda-week"
        style={{
          gridTemplateColumns: `repeat(${days.length}, minmax(96px, 1fr))`,
          minWidth: days.length * 96,
        }}
      >
        {days.map((d, i) => {
          const assessments = sources.flatMap((s) =>
            s.agenda.assessments
              .filter((a) => a.date === d && !a.cancellation)
              .map((a) => ({ a, label: s.label })),
          );
          const assignments = sources.flatMap((s) =>
            s.agenda.assignments.filter((a) => a.dueOn === d).map((a) => ({ a, label: s.label })),
          );
          const empty = assessments.length === 0 && assignments.length === 0 && highlight !== d;
          const headingId = `${id}-${d}`;
          return (
            <section
              key={d}
              aria-labelledby={headingId}
              className={d === today ? 'today' : undefined}
            >
              <Heading id={headingId} className="wh">
                {WEEKDAYS[i + 1]} {shortDate(d).slice(4)}
                {d === today ? <span className="wh-today">, oggi</span> : null}
              </Heading>
              {empty ? (
                <p className="agenda-none">Niente in programma</p>
              ) : (
                <ul>
                  {assessments.map(({ a, label }) => (
                    <li key={a.id} className="evt test">
                      {label ? `${label} · ` : ''}
                      {ASSESSMENT_KIND_LABELS[a.kind]}: {subjectName(a.subjectId)}
                      {a.description ? (
                        <span style={{ display: 'block', opacity: 0.8 }}>{a.description}</span>
                      ) : null}
                      {a.papersReleasedAt ? (
                        <span style={{ display: 'block', opacity: 0.8 }}>Prova da scaricare</span>
                      ) : null}
                    </li>
                  ))}
                  {assignments.map(({ a, label }) => (
                    <li key={a.id} className="evt">
                      {label ? `${label} · ` : ''}
                      Compiti di {subjectName(a.subjectId)}: {a.text}
                    </li>
                  ))}
                  {highlight === d ? <li className="evt conflict">La nuova verifica</li> : null}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </Scroll>
  );
}
