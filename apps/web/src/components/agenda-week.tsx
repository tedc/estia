'use client';

import type { Agenda } from '@registro/contracts';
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
 */
export function AgendaWeek({
  monday,
  sources,
  subjectName,
  highlight,
}: {
  monday: string;
  sources: AgendaSource[];
  subjectName: (id: string) => string;
  highlight?: string | null;
}) {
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
        className="week"
        style={{
          ['--days' as string]: days.length,
          gridTemplateColumns: `repeat(${days.length}, minmax(96px, 1fr))`,
          minWidth: days.length * 96,
        }}
      >
        {days.map((d, i) => (
          <div key={d} className={`wh${d === today ? ' today' : ''}`}>
            {WEEKDAYS[i + 1]} {shortDate(d).slice(4)}
          </div>
        ))}
        {days.map((d) => (
          <div key={d} className={d === today ? 'today' : undefined} style={{ minHeight: 120 }}>
            {sources.flatMap((s) =>
              s.agenda.assessments
                .filter((a) => a.date === d && !a.cancellation)
                .map((a) => (
                  <span
                    key={a.id}
                    className={`evt test${highlight === d ? '' : ''}`}
                    title={a.description}
                  >
                    {s.label ? `${s.label} · ` : ''}
                    {ASSESSMENT_KIND_LABELS[a.kind]}: {subjectName(a.subjectId)}
                    {a.description ? (
                      <span style={{ display: 'block', opacity: 0.8 }}>{a.description}</span>
                    ) : null}
                    {a.papersReleasedAt ? (
                      <span style={{ display: 'block', opacity: 0.8 }}>Prova da scaricare</span>
                    ) : null}
                  </span>
                )),
            )}
            {sources.flatMap((s) =>
              s.agenda.assignments
                .filter((a) => a.dueOn === d)
                .map((a) => (
                  <span key={a.id} className="evt">
                    {s.label ? `${s.label} · ` : ''}
                    Compiti di {subjectName(a.subjectId)}: {a.text}
                  </span>
                )),
            )}
            {highlight === d ? <span className="evt conflict">La nuova verifica</span> : null}
          </div>
        ))}
      </div>
    </Scroll>
  );
}
