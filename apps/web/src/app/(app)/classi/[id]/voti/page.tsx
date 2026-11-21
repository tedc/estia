'use client';

import {
  ClassAveragesSchema,
  ClassRulesSchema,
  ClassSubjectAbsencesSchema,
  EnrollmentSchema,
  type Grade,
  GradeSchema,
  PeriodSchema,
  SchoolYearSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type KeyboardEvent, useId, useMemo, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { JudgementBook } from '@/components/judgement-book';
import { CancelDialog } from '@/components/register/hours-table';
import { SubjectHours } from '@/components/register/subject-hours';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Block,
  Dialog,
  Dots,
  Empty,
  ErrorNote,
  GradeChip,
  Loading,
  Scroll,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  byName,
  formatAverage,
  formatDate,
  GRADE_KIND_LABELS,
  gradeDetail,
  todayIso,
} from '@/lib/format';

interface Column {
  key: string;
  date: string;
  kind: string;
}

interface Student {
  id: string;
  familyName: string;
  givenName: string;
}

/** «orale del 12/11/2026»: a column as the teacher reads it. */
const columnName = (c: Column) =>
  `${(GRADE_KIND_LABELS[c.kind] ?? c.kind).toLowerCase()} del ${formatDate(c.date)}`;

/**
 * The grade book of the class: judgements where its level evaluates everyday tests with them
 * (ORD-8, the primaria by default, `GET /classes/:id/rules`), marks otherwise.
 */
export default function ClassGradesPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call } = useSession();
  const rules = useLoad(
    () => call(`/classes/${classId}/rules`, { schema: ClassRulesSchema }),
    [call, classId],
  );
  if (!rules.data && !rules.error) return <Loading />;
  return rules.data?.rules.dailyEvaluation === 'judgements' ? (
    <JudgementBook classId={classId} />
  ) : (
    <MarkBook />
  );
}

/**
 * The grade book of one subject: one column per test, grades typed in the cell, Enter goes to
 * the next student. Averages, class average and the count under the pass mark come from the API
 * (`GET /classes/:id/averages`), for the period chosen.
 */
function MarkBook() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, directory, me, can, subjectName, personName } = useSession();
  const toast = useToast();
  const today = todayIso();
  const posts = (directory?.teachings ?? []).filter((t) => t.classGroupId === classId);
  const mine = [
    ...new Set(posts.filter((t) => t.teacherId === me.user.id).map((t) => t.subjectId)),
  ];
  const all = [...new Set(posts.map((t) => t.subjectId))];
  const choices = can.office || can.coordinator ? all : mine;
  const [subjectId, setSubjectId] = useState<string>(mine[0] ?? choices[0] ?? '');
  const [periodId, setPeriodId] = useState<string>('all');
  const [extra, setExtra] = useState<Column[]>([]);
  const [newDate, setNewDate] = useState(today);
  const [newKind, setNewKind] = useState('oral');
  const [cancelling, setCancelling] = useState<Grade | null>(null);
  // The cells the API refused, with its message: `studentId|column`.
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const invalidId = useId();
  const [details, setDetails] = useState<{ grade: Grade; student: string } | null>(null);

  const { data, error, reload } = useLoad(async () => {
    if (!subjectId) return null;
    const [enrollments, grades, years] = await Promise.all([
      call(`/classes/${classId}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
      call(`/classes/${classId}/grades?subjectId=${subjectId}`, { schema: z.array(GradeSchema) }),
      call('/school-years', { schema: z.array(SchoolYearSchema) }),
    ]);
    const year = years.find((y) => y.startsOn <= today && today <= y.endsOn) ?? years[0];
    const periods = year
      ? await call(`/school-years/${year.id}/periods`, { schema: z.array(PeriodSchema) })
      : [];
    return { enrollments, grades, periods };
  }, [call, classId, subjectId, today]);

  const period = data?.periods.find((p) => p.id === periodId);
  const averages = useLoad(async () => {
    if (!subjectId) return null;
    const range = period ? `&from=${period.startsOn}&to=${period.endsOn}` : '';
    return call(`/classes/${classId}/averages?subjectId=${subjectId}${range}`, {
      schema: ClassAveragesSchema,
    });
  }, [call, classId, subjectId, period?.id, data]);

  // The hours of the subject each student missed in the period (REG-9), on their name.
  const missed = useLoad(async () => {
    if (!subjectId) return null;
    const range = period ? `&from=${period.startsOn}&to=${period.endsOn}` : '';
    return call(`/classes/${classId}/subject-absences?subjectId=${subjectId}${range}`, {
      schema: ClassSubjectAbsencesSchema,
    }).catch(() => null);
  }, [call, classId, subjectId, period?.id]);

  const view = useMemo(() => {
    if (!data) return null;
    const period = data.periods.find((p) => p.id === periodId);
    const inPeriod = (d: string) => !period || (d >= period.startsOn && d <= period.endsOn);
    const grades = data.grades.filter((g) => inPeriod(g.date));
    const keys = new Map<string, Column>();
    for (const g of grades)
      keys.set(`${g.date}|${g.kind}`, { key: `${g.date}|${g.kind}`, date: g.date, kind: g.kind });
    for (const c of extra) keys.set(c.key, c);
    const columns = [...keys.values()].sort(
      (a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind),
    );
    const students = data.enrollments.map((e) => ({ ...e.student, id: e.studentId })).sort(byName);
    const averageOf = (studentId: string) =>
      averages.data?.students.find((a) => a.studentId === studentId)?.average ?? null;
    return { columns, students, grades, averageOf };
  }, [data, periodId, extra, averages.data]);

  async function save(student: Student, column: Column, input: HTMLInputElement) {
    const written = input.value.trim();
    if (!written) return true;
    const cell = `${student.id}|${column.key}`;
    const ok = await toast.run(
      () =>
        call('/grades', {
          method: 'POST',
          body: {
            studentId: student.id,
            subjectId,
            date: column.date,
            kind: column.kind,
            written,
          },
        }),
      `Voto ${written} registrato`,
      {
        // The message names the student and the column; the cell is marked (WCAG 3.3.1).
        what: `Voto di ${student.familyName} ${student.givenName}, ${columnName(column)}`,
        onError: (_e, message) => setInvalid((prev) => ({ ...prev, [cell]: message })),
      },
    );
    if (ok) {
      input.value = '';
      clearInvalid(cell);
      void reload();
    }
    return ok;
  }
  function clearInvalid(cell: string) {
    setInvalid((prev) => {
      if (!(cell in prev)) return prev;
      const next = { ...prev };
      delete next[cell];
      return next;
    });
  }

  /** Enter saves and goes down; arrows move between cells like a spreadsheet. */
  async function onCellKey(e: KeyboardEvent<HTMLInputElement>, student: Student, column: Column) {
    const cell = e.currentTarget;
    const move = (dr: number, dc: number) => {
      const r = Number(cell.dataset.r) + dr;
      const c = Number(cell.dataset.c) + dc;
      document.querySelector<HTMLInputElement>(`input[data-r="${r}"][data-c="${c}"]`)?.focus();
    };
    if (e.key === 'Enter') {
      e.preventDefault();
      if (await save(student, column, cell)) move(1, 0);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1, 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1, 0);
    } else if (e.key === 'ArrowRight' && cell.selectionStart === cell.value.length) move(0, 1);
    else if (e.key === 'ArrowLeft' && cell.selectionStart === 0) move(0, -1);
  }

  if (choices.length === 0)
    return (
      <Empty title="Non ci sono materie da mostrare.">
        Vedi i voti delle materie che insegni in questa classe. La segreteria assegna le cattedre.
      </Empty>
    );

  const classAverage = averages.data?.classAverage ?? null;
  const passMark = averages.data?.passMark ?? 6;

  return (
    <>
      <div className="head" style={{ marginTop: 18 }}>
        <div className="actions">
          <SelectField
            className="compact inline-label"
            label="Materia"
            value={subjectId}
            onChange={setSubjectId}
            options={choices.map((s) => [s, subjectName(s)] as const)}
          />
          <SelectField
            className="compact inline-label"
            label="Periodo"
            value={periodId}
            onChange={setPeriodId}
            options={[
              ['all', 'Tutto l’anno'],
              ...(data?.periods.map((p) => [p.id, p.name] as const) ?? []),
            ]}
          />
        </div>
        {view ? (
          <div className="stats">
            <Stat
              label="Media della classe"
              value={formatAverage(classAverage)}
              tone={classAverage !== null && classAverage < passMark ? 'red' : undefined}
            />
            <Stat label="Prove" value={view.columns.length} />
            <Stat
              label={`Sotto il ${String(passMark).replace('.', ',')}`}
              value={averages.data?.belowPassMark ?? 0}
              tone="red"
            />
          </div>
        ) : null}
      </div>

      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!view ? (
        <Loading />
      ) : (
        <Block
          title={`Voti di ${subjectName(subjectId)}`}
          hint="Scrivi il voto nella cella («6+», «7½», «5/6») e premi Invio; le frecce spostano tra le celle."
          action={
            mine.includes(subjectId) ? (
              <form
                className="actions"
                onSubmit={(e) => {
                  e.preventDefault();
                  const key = `${newDate}|${newKind}`;
                  setExtra((x) => [
                    ...x.filter((c) => c.key !== key),
                    { key, date: newDate, kind: newKind },
                  ]);
                }}
              >
                <DateField
                  className="compact"
                  hideLabel
                  label="Data della prova"
                  value={newDate}
                  max={today}
                  onChange={(d) => setNewDate(d ?? '')}
                />
                <SelectField
                  className="compact"
                  hideLabel
                  label="Tipo di prova"
                  value={newKind}
                  onChange={setNewKind}
                  options={Object.entries(GRADE_KIND_LABELS).map(([k, v]) => [k, v] as const)}
                />
                <button type="submit" className="btn small">
                  Nuova prova per tutti
                </button>
              </form>
            ) : null
          }
        >
          <Scroll>
            <table className="table dense">
              <caption className="sr-only">
                Voti di {subjectName(subjectId)} per studente e prova
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky-col">
                    Studente
                  </th>
                  {view.columns.map((c) => (
                    <th key={c.key} scope="col" className="c">
                      {formatDate(c.date).slice(0, 5)}
                      <br />
                      <span style={{ fontWeight: 400 }}>{GRADE_KIND_LABELS[c.kind]}</span>
                    </th>
                  ))}
                  <th scope="col" className="r">
                    {period
                      ? `Media del ${period.name.charAt(0).toLowerCase()}${period.name.slice(1)}`
                      : 'Media dell’anno'}
                  </th>
                  <th scope="col">Andamento</th>
                </tr>
              </thead>
              <tbody>
                {view.students.map((s, r) => {
                  const avg = view.averageOf(s.id);
                  const own = view.grades.filter((g) => g.studentId === s.id);
                  return (
                    <tr key={s.id}>
                      <th scope="row" className="sticky-col" style={{ whiteSpace: 'nowrap' }}>
                        <Link href={`/studenti/${s.id}`} style={{ color: 'inherit' }}>
                          {s.familyName} {s.givenName}
                        </Link>{' '}
                        <SubjectHours
                          totals={missed.data?.students.find((x) => x.studentId === s.id)}
                          subjectName={subjectName(subjectId)}
                        />
                      </th>
                      {view.columns.map((c, ci) => {
                        const here = own.filter((g) => g.date === c.date && g.kind === c.kind);
                        const editable = mine.includes(subjectId);
                        return (
                          <td key={c.key} className="c">
                            <div
                              className="actions"
                              style={{ justifyContent: 'center', flexWrap: 'nowrap' }}
                            >
                              {here.map((g) => (
                                // Every grade stays reachable and says everything in its name;
                                // «Annulla» is in its details only when it can be done (A11Y-11);
                                // the name starts with the grade as seen (WCAG 2.5.3).
                                <button
                                  key={g.id}
                                  type="button"
                                  className="cellbtn"
                                  onClick={() =>
                                    setDetails({
                                      grade: g,
                                      student: `${s.familyName} ${s.givenName}`,
                                    })
                                  }
                                  title={`${g.comment ?? ''} ${personName(g.teacherId)}`.trim()}
                                  aria-label={`Voto ${g.written} di ${s.familyName} ${s.givenName}: ${gradeDetail(g, personName(g.teacherId))}`}
                                >
                                  <GradeChip
                                    written={g.written}
                                    value={g.value}
                                    cancelled={Boolean(g.cancellation)}
                                  />
                                </button>
                              ))}
                              {editable && here.filter((g) => !g.cancellation).length === 0
                                ? (() => {
                                    const refused = invalid[`${s.id}|${c.key}`];
                                    const errorId = `${invalidId}-${r}-${ci}`;
                                    return (
                                      <>
                                        <input
                                          className="cell"
                                          style={{ width: 52 }}
                                          data-r={r}
                                          data-c={ci}
                                          maxLength={10}
                                          autoComplete="off"
                                          aria-label={`Voto di ${s.familyName} ${s.givenName}, ${GRADE_KIND_LABELS[c.kind]} del ${formatDate(c.date)}`}
                                          aria-invalid={refused ? true : undefined}
                                          aria-describedby={refused ? errorId : undefined}
                                          onInput={() => clearInvalid(`${s.id}|${c.key}`)}
                                          onKeyDown={(e) => void onCellKey(e, s, c)}
                                          onBlur={(e) => {
                                            // A value already refused is not sent again on its
                                            // way out (to «Chiudi il messaggio», say): only
                                            // once the teacher changes it.
                                            if (e.currentTarget.value.trim() && !refused)
                                              void save(s, c, e.currentTarget);
                                          }}
                                        />
                                        {refused ? (
                                          <span id={errorId} className="sr-only">
                                            {refused}
                                          </span>
                                        ) : null}
                                      </>
                                    );
                                  })()
                                : null}
                            </div>
                          </td>
                        );
                      })}
                      <td className="r">
                        <strong className={avg !== null && avg < passMark ? 'red-text' : undefined}>
                          {formatAverage(avg)}
                        </strong>
                      </td>
                      <td>
                        <Dots
                          values={own.filter((g) => !g.cancellation).map((g) => g.value)}
                          width={120}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
          {view.columns.length === 0 ? (
            <Empty title="Ancora nessun voto in questo periodo.">
              Crea una prova con «Nuova prova per tutti» e scrivi i voti nelle celle, oppure dai un
              voto durante l’appello.
            </Empty>
          ) : null}
          <p className="label" style={{ marginTop: 10 }}>
            Un voto non si cancella: si annulla con un motivo, e resta visibile barrato. Apri un
            voto per leggerne tipo, data, docente e commento; se l’hai dato tu, da lì lo annulli.
          </p>
        </Block>
      )}
      {details ? (
        <GradeDetails
          grade={details.grade}
          student={details.student}
          teacher={personName(details.grade.teacherId)}
          mayCancel={!details.grade.cancellation && details.grade.teacherId === me.user.id}
          onClose={() => setDetails(null)}
          onCancel={() => {
            setCancelling(details.grade);
            setDetails(null);
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla il voto ${cancelling.written} del ${formatDate(cancelling.date)}`}
          hint="Il voto resta nel registro barrato, con il motivo: la famiglia vede che è stato annullato."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(`/grades/${cancelling.id}/cancel`, { method: 'POST', body: { reason } }),
                'Voto annullato',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

/**
 * One grade in full: kind, date, teacher, comment, as text for everyone (A11Y-11). «Annulla il
 * voto» is there only for who gave it, while it is still valid.
 */
function GradeDetails({
  grade,
  student,
  teacher,
  mayCancel,
  onClose,
  onCancel,
}: {
  grade: Grade;
  student: string;
  teacher: string;
  mayCancel: boolean;
  onClose: () => void;
  onCancel: () => void;
}) {
  const rows: [string, string][] = [
    [
      'Voto',
      `${grade.written}${grade.spoken && grade.spoken !== grade.written ? ` (${grade.spoken})` : ''}`,
    ],
    ['Tipo', GRADE_KIND_LABELS[grade.kind] ?? grade.kind],
    ['Data', formatDate(grade.date)],
    ['Docente', teacher],
    ['Commento', grade.comment || 'Nessuno'],
    ['Peso nella media', String(grade.weight).replace('.', ',')],
    [
      'Stato',
      grade.cancellation
        ? `Annullato: ${grade.cancellation.reason}`
        : grade.visibleToFamily
          ? 'Valido, visibile alla famiglia'
          : 'Valido, non visibile alla famiglia',
    ],
  ];
  return (
    <Dialog title={`Voto di ${student}`} onClose={onClose}>
      <dl className="grade-facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="actions" style={{ marginTop: 14 }}>
        {mayCancel ? (
          <button type="button" className="btn danger" onClick={onCancel}>
            Annulla il voto
          </button>
        ) : null}
        <button type="button" className="btn ghost" onClick={onClose}>
          Chiudi
        </button>
      </div>
    </Dialog>
  );
}
