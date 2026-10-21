'use client';

import type { StudentOverview } from '@registro/contracts';
import { formatAverage, formatDate, GRADE_KIND_LABELS } from '@/lib/format';
import { Block, Dots, Empty, GradeChip } from './ui';

/** Grades by subject with the API's averages and the trend on the 1-10 line. */
export function StudentGrades({
  overview,
  title = 'Andamento per materia',
}: {
  overview: StudentOverview;
  title?: string;
}) {
  const subjects = [...overview.averages].sort((a, b) =>
    a.subjectName.localeCompare(b.subjectName, 'it'),
  );
  return (
    <Block title={title} hint="Media di tutti i voti dell’anno; i voti annullati sono barrati">
      {subjects.length === 0 ? (
        <Empty title="Ancora nessun voto." />
      ) : (
        <div className="wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Materia</th>
                <th scope="col">Voti</th>
                <th scope="col" className="r">
                  Media
                </th>
                <th scope="col">Andamento</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => {
                const grades = overview.grades
                  .filter((g) => g.subjectId === s.subjectId)
                  .sort((a, b) => a.date.localeCompare(b.date));
                return (
                  <tr key={s.subjectId}>
                    <th scope="row">{s.subjectName}</th>
                    <td>
                      <div className="tags">
                        {grades.map((g) => (
                          <GradeChip
                            key={g.id}
                            written={g.written}
                            value={g.value}
                            cancelled={Boolean(g.cancellation)}
                            title={`${formatDate(g.date)}, ${GRADE_KIND_LABELS[g.kind]?.toLowerCase()}${g.comment ? `: ${g.comment}` : ''}`}
                          />
                        ))}
                      </div>
                    </td>
                    <td className="r">
                      <strong
                        className={s.average !== null && s.average < 6 ? 'red-text' : undefined}
                      >
                        {formatAverage(s.average)}
                      </strong>
                    </td>
                    <td>
                      <Dots
                        values={grades.filter((g) => !g.cancellation).map((g) => g.value)}
                        width={120}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Block>
  );
}
