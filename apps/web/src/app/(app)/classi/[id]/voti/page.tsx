'use client';

import {
  EnrollmentSchema,
  type Grade,
  GradeSchema,
  PeriodSchema,
  SchoolYearSchema,
  StudentOverviewSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type KeyboardEvent, useMemo, useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dots, Empty, ErrorNote, GradeChip, Loading, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { byName, formatAverage, formatDate, GRADE_KIND_LABELS, todayIso } from '@/lib/format';

interface Column {
  key: string;
  date: string;
  kind: string;
}

/**
 * The grade book of one subject: one column per test, grades typed in the cell, Enter goes to
 * the next student. Averages come from the API (`/students/:id/overview`).
 */
export default function ClassGradesPage() {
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

  const { data, error, reload } = useLoad(async () => {
    if (!subjectId) return null;
    const [enrollments, grades, years] = await Promise.all([
      call(`/classes/${classId}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
      call(`/classes/${classId}/grades?subjectId=${subjectId}`, { schema: z.array(GradeSchema) }),
      call('/school-years', { schema: z.array(SchoolYearSchema) }),
    ]);
    const year = years.find((y) => y.startsOn <= today && today <= y.endsOn) ?? years[0];
    const [periods, overviews] = await Promise.all([
      year
        ? call(`/school-years/${year.id}/periods`, { schema: z.array(PeriodSchema) })
        : Promise.resolve([]),
      Promise.all(
        enrollments.map((e) =>
          call(`/students/${e.studentId}/overview`, { schema: StudentOverviewSchema }).catch(
            () => null,
          ),
        ),
      ),
    ]);
    return { enrollments, grades, periods, overviews };
  }, [call, classId, subjectId, today]);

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
      data.overviews
        .find((o) => o?.student.id === studentId)
        ?.averages.find((a) => a.subjectId === subjectId)?.average ?? null;
    const averages = students.map((s) => averageOf(s.id)).filter((a): a is number => a !== null);
    return { columns, students, grades, averageOf, averages };
  }, [data, periodId, extra, subjectId]);

  async function save(studentId: string, column: Column, input: HTMLInputElement) {
    const written = input.value.trim();
    if (!written) return true;
    const ok = await toast.run(
      () =>
        call('/grades', {
          method: 'POST',
          body: { studentId, subjectId, date: column.date, kind: column.kind, written },
        }),
      `Voto ${written} registrato`,
    );
    if (ok) {
      input.value = '';
      void reload();
    }
    return ok;
  }

  /** Enter saves and goes down; arrows move between cells like a spreadsheet. */
  async function onCellKey(e: KeyboardEvent<HTMLInputElement>, studentId: string, column: Column) {
    const cell = e.currentTarget;
    const move = (dr: number, dc: number) => {
      const r = Number(cell.dataset.r) + dr;
      const c = Number(cell.dataset.c) + dc;
      document.querySelector<HTMLInputElement>(`input[data-r="${r}"][data-c="${c}"]`)?.focus();
    };
    if (e.key === 'Enter') {
      e.preventDefault();
      if (await save(studentId, column, cell)) move(1, 0);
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

  const classAverage =
    view && view.averages.length > 0
      ? view.averages.reduce((a, b) => a + b, 0) / view.averages.length
      : null;

  return (
    <>
      <div className="head" style={{ marginTop: 18 }}>
        <div className="actions">
          <label className="label actions">
            Materia
            <select
              className="input small"
              style={{ width: 'auto' }}
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              {choices.map((s) => (
                <option key={s} value={s}>
                  {subjectName(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="label actions">
            Periodo
            <select
              className="input small"
              style={{ width: 'auto' }}
              value={periodId}
              onChange={(e) => setPeriodId(e.target.value)}
            >
              <option value="all">Tutto l’anno</option>
              {data?.periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {view ? (
          <div className="stats">
            <Stat
              label="Media della classe"
              value={formatAverage(classAverage)}
              tone={classAverage !== null && classAverage < 6 ? 'red' : undefined}
            />
            <Stat label="Prove" value={view.columns.length} />
            <Stat label="Sotto il 6" value={view.averages.filter((a) => a < 6).length} tone="red" />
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
                <input
                  type="date"
                  className="input small"
                  style={{ width: 'auto' }}
                  value={newDate}
                  max={today}
                  onChange={(e) => setNewDate(e.target.value)}
                  aria-label="Data della prova"
                />
                <select
                  className="input small"
                  style={{ width: 'auto' }}
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value)}
                  aria-label="Tipo di prova"
                >
                  {Object.entries(GRADE_KIND_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn small">
                  Nuova prova per tutti
                </button>
              </form>
            ) : null
          }
        >
          <div className="wrap">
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
                    Media dell’anno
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
                        </Link>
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
                                <button
                                  key={g.id}
                                  type="button"
                                  className="cellbtn"
                                  disabled={Boolean(g.cancellation) || g.teacherId !== me.user.id}
                                  onClick={() => setCancelling(g)}
                                  title={`${g.comment ?? ''} ${personName(g.teacherId)}`.trim()}
                                  aria-label={`${g.written}${g.cancellation ? ', annullato' : ''}: annulla il voto`}
                                >
                                  <GradeChip
                                    written={g.written}
                                    value={g.value}
                                    cancelled={Boolean(g.cancellation)}
                                  />
                                </button>
                              ))}
                              {editable && here.filter((g) => !g.cancellation).length === 0 ? (
                                <input
                                  className="cell"
                                  style={{ width: 52 }}
                                  data-r={r}
                                  data-c={ci}
                                  maxLength={10}
                                  autoComplete="off"
                                  aria-label={`Voto di ${s.familyName} ${s.givenName}, ${GRADE_KIND_LABELS[c.kind]} del ${formatDate(c.date)}`}
                                  onKeyDown={(e) => void onCellKey(e, s.id, c)}
                                  onBlur={(e) => {
                                    if (e.currentTarget.value.trim())
                                      void save(s.id, c, e.currentTarget);
                                  }}
                                />
                              ) : null}
                            </div>
                          </td>
                        );
                      })}
                      <td className="r">
                        <strong className={avg !== null && avg < 6 ? 'red-text' : undefined}>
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
          </div>
          {view.columns.length === 0 ? (
            <Empty title="Ancora nessun voto in questo periodo.">
              Crea una prova con «Nuova prova per tutti» e scrivi i voti nelle celle, oppure dai un
              voto durante l’appello.
            </Empty>
          ) : null}
          <p className="label" style={{ marginTop: 10 }}>
            Un voto non si cancella: si annulla con un motivo, e resta visibile barrato. Clicca un
            voto che hai dato tu per annullarlo.
          </p>
        </Block>
      )}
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
