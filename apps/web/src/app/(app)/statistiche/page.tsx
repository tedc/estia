'use client';

import {
  ClassAttendanceStatsSchema,
  ClassRiskSchema,
  GradeStatsSchema,
  SchoolStatsSchema,
  UnsignedHoursStatsSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { Block, Empty, ErrorNote, Loading, Meter, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { formatAverage, formatMinutes, RISK_SIGNAL_LABELS } from '@/lib/format';
import { EvacuationSummaryBlock } from './evacuation-summary-block';

const VALIDITY: Record<string, string> = {
  ok: 'Regolare',
  at_risk: 'Vicino al limite',
  over_limit: 'Oltre il limite',
  unknown: 'Da verificare',
};

/**
 * Statistics and alarms, computed by the API: absences against the limit of the year, students
 * with signals of dropping out, grade distribution per subject; for the presidenza the whole
 * school and the hours left unsigned per teacher.
 */
export default function StatisticsPage() {
  const { call, can, myClasses } = useSession();
  const { year } = useCurrentYear();
  const [classId, setClassId] = useState(myClasses[0]?.id ?? '');
  useEffect(() => {
    if (!classId && myClasses[0]) setClassId(myClasses[0].id);
  }, [classId, myClasses]);

  const school = useLoad(async () => {
    if (!can.presidenza || !year) return null;
    const [stats, unsigned] = await Promise.all([
      call(`/statistics/school?schoolYearId=${year.id}`, { schema: SchoolStatsSchema }),
      call('/statistics/unsigned-hours', { schema: UnsignedHoursStatsSchema }),
    ]);
    return { stats, unsigned };
  }, [call, can.presidenza, year?.id]);
  const cls = useLoad(async () => {
    if (!classId) return null;
    const c = `/classes/${classId}/statistics`;
    const [attendance, risk, grades] = await Promise.all([
      call(`${c}/attendance`, { schema: ClassAttendanceStatsSchema }),
      call(`${c}/risk`, { schema: ClassRiskSchema }),
      call(`${c}/grades`, { schema: GradeStatsSchema }),
    ]);
    return { attendance, risk, grades };
  }, [call, classId]);

  return (
    <>
      <PageHead
        title="Statistiche"
        subtitle="Assenze rispetto al limite, segnali di rischio, voti per materia"
        aside={
          <SelectField
            className="compact inline-label"
            label="Classe"
            value={classId}
            onChange={setClassId}
            options={myClasses.map((c) => [c.id, c.name] as const)}
          />
        }
      />
      {school.error ? <ErrorNote error={school.error} retry={school.reload} /> : null}
      {school.data ? (
        <div className="cols">
          <Block
            title="Scuola"
            className="wide"
            hint={`${school.data.stats.classes.length} classi`}
          >
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Classe</th>
                    <th scope="col" className="r">
                      Studenti
                    </th>
                    <th scope="col" className="r">
                      Vicini al limite di assenze
                    </th>
                    <th scope="col" className="r">
                      Oltre il limite
                    </th>
                    {school.data.stats.dropoutShown ? (
                      <th scope="col" className="r">
                        Rischio di dispersione alto
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {school.data.stats.classes.map((c) => (
                    <tr key={c.classGroupId}>
                      <th scope="row">
                        <button
                          type="button"
                          className="cellbtn"
                          aria-pressed={c.classGroupId === classId}
                          onClick={() => setClassId(c.classGroupId)}
                        >
                          {c.className}
                        </button>
                      </th>
                      <td className="r num">{c.students}</td>
                      <td className={`r num${c.validityAtRisk ? ' amber-text' : ''}`}>
                        {c.validityAtRisk}
                      </td>
                      <td className={`r num${c.validityOverLimit ? ' red-text' : ''}`}>
                        {c.validityOverLimit}
                      </td>
                      {school.data?.stats.dropoutShown ? (
                        <td className={`r num${c.dropoutHigh ? ' red-text' : ''}`}>
                          {c.dropoutHigh}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          </Block>
          <Block title="Ore non firmate" hint="Questa settimana">
            {school.data.unsigned.teachers.filter((t) => t.unsigned > 0).length === 0 ? (
              <p className="empty">Tutte le ore in orario sono firmate.</p>
            ) : (
              <ul className="plain todo-list">
                {school.data.unsigned.teachers
                  .filter((t) => t.unsigned > 0)
                  .sort((a, b) => b.unsigned - a.unsigned)
                  .map((t) => (
                    <li key={t.teacherId} className="todo">
                      <div className="what">
                        {t.displayName}
                        <small>
                          {t.signed} firmate su {t.expected}
                        </small>
                      </div>
                      <span className="tag amber">{t.unsigned} da firmare</span>
                    </li>
                  ))}
              </ul>
            )}
          </Block>
          {year ? <EvacuationSummaryBlock schoolYearId={year.id} /> : null}
        </div>
      ) : null}

      {!classId ? (
        <Empty title="Nessuna classe.">
          Le statistiche si vedono per le classi in cui insegni.
        </Empty>
      ) : cls.error ? (
        <ErrorNote error={cls.error} retry={cls.reload} />
      ) : !cls.data ? (
        <Loading />
      ) : (
        <>
          <div className="cols">
            <Block
              title="Segnali di rischio"
              hint="Da approfondire con la famiglia, non un giudizio"
            >
              {!cls.data.risk.shown ? (
                <p className="empty">
                  La scuola non ti mostra i segnali di rischio di questa classe: chi li vede lo
                  decide la presidenza in «Parametri della scuola».
                </p>
              ) : cls.data.risk.students.length === 0 ? (
                <p className="empty">Nessuno studente con segnali di rischio.</p>
              ) : (
                <ul className="plain todo-list">
                  {cls.data.risk.students.map((s) => (
                    <li key={s.studentId} className="todo">
                      <span className={`tag ${s.level === 'high' ? 'red' : 'amber'}`}>
                        {s.level === 'high' ? 'Alto' : 'Attenzione'}
                      </span>
                      <div className="what">
                        <Link href={`/studenti/${s.studentId}`} style={{ color: 'inherit' }}>
                          {s.familyName} {s.givenName}
                        </Link>
                        <small>{s.signals.map((x) => RISK_SIGNAL_LABELS[x]).join(', ')}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Block>
            <Block title="Voti per materia" className="wide">
              {cls.data.grades.subjects.length === 0 ? (
                <p className="empty">Nessun voto nel periodo.</p>
              ) : (
                <Scroll>
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Materia</th>
                        <th scope="col" className="r">
                          Voti
                        </th>
                        <th scope="col" className="r">
                          Media
                        </th>
                        <th scope="col">Distribuzione (dal 1 al 10)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cls.data.grades.subjects.map((s) => {
                        const max = Math.max(1, ...s.distribution.map((d) => d.count));
                        return (
                          <tr key={s.subjectId}>
                            <th scope="row">{s.subjectName}</th>
                            <td className="r num">{s.count}</td>
                            <td className={`r num${(s.average ?? 10) < 6 ? ' red-text' : ''}`}>
                              {formatAverage(s.average)}
                            </td>
                            <td>
                              <span className="sr-only">
                                {s.distribution.map((d) => `${d.grade}: ${d.count}`).join(', ')}
                              </span>
                              <span
                                aria-hidden="true"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'flex-end',
                                  gap: 2,
                                  height: 28,
                                }}
                              >
                                {s.distribution.map((d) => (
                                  <span
                                    key={d.grade}
                                    title={`${d.grade}: ${d.count}`}
                                    style={{
                                      width: 10,
                                      height: `${Math.max(2, (d.count / max) * 28)}px`,
                                      background: d.grade < 6 ? 'var(--red)' : 'var(--ink)',
                                      opacity: d.count ? 1 : 0.15,
                                      borderRadius: 2,
                                    }}
                                  />
                                ))}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </Scroll>
              )}
            </Block>
          </div>
          <Block title="Assenze rispetto al limite" hint="Le deroghe non contano">
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Studente</th>
                    <th scope="col">Stato</th>
                    <th scope="col" className="r">
                      Assenze
                    </th>
                    <th scope="col">Del limite</th>
                  </tr>
                </thead>
                <tbody>
                  {[...cls.data.attendance.students]
                    .sort((a, b) => (b.share ?? 0) - (a.share ?? 0))
                    .map((s) => {
                      const used = s.allowedAbsentMinutes
                        ? s.countedAbsentMinutes / s.allowedAbsentMinutes
                        : null;
                      return (
                        <tr key={s.studentId}>
                          <th scope="row">
                            {s.familyName} {s.givenName}
                          </th>
                          <td>
                            <span
                              className={`tag ${s.status === 'over_limit' ? 'red' : s.status === 'at_risk' ? 'amber' : ''}`}
                            >
                              {VALIDITY[s.status]}
                            </span>
                          </td>
                          <td className="r num">
                            {formatMinutes(s.countedAbsentMinutes)}
                            {s.allowedAbsentMinutes ? (
                              <span className="label">
                                {' '}
                                su {formatMinutes(s.allowedAbsentMinutes)}
                              </span>
                            ) : null}
                          </td>
                          <td style={{ width: 160 }}>
                            {used !== null ? (
                              <Meter
                                ratio={used}
                                tone={
                                  s.status === 'over_limit'
                                    ? 'red'
                                    : s.status === 'at_risk'
                                      ? 'amber'
                                      : undefined
                                }
                              />
                            ) : (
                              <span className="label">Monte ore mancante</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </Scroll>
          </Block>
        </>
      )}
    </>
  );
}
