'use client';

import {
  ClassJudgementsSchema,
  EnrollmentSchema,
  type GradeJudgement,
  PeriodSchema,
  SchoolYearSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { type KeyboardEvent, useMemo, useState } from 'react';
import { z } from 'zod';
import { byName, formatDate, GRADE_KIND_LABELS, todayIso } from '@/lib/format';
import { Checkbox, DateField, SelectField } from './fields';
import { CancelDialog } from './register/hours-table';
import { useSession } from './session';
import { JUDGEMENT_DIRECTION_LABELS, JudgementChip } from './student-judgements';
import { useToast } from './toast';
import { Block, Empty, ErrorNote, Loading, Scroll, Stat } from './ui';
import { useLoad } from './use-load';

interface Column {
  key: string;
  date: string;
  kind: string;
}

/**
 * The grade book of a class whose everyday tests are evaluated with judgements (ORD-8, the
 * primaria by default): one column per test, one key per judgement («1» the best) saves it and
 * goes to the next pupil. No average: the last judgement and whether it is better or worse.
 */
export function JudgementBook({ classId }: { classId: string }) {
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
  const [visible, setVisible] = useState(true);
  const [cancelling, setCancelling] = useState<GradeJudgement | null>(null);

  const { data, error, reload } = useLoad(async () => {
    if (!subjectId) return null;
    const [enrollments, book, years] = await Promise.all([
      call(`/classes/${classId}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
      call(`/classes/${classId}/judgements?subjectId=${subjectId}`, {
        schema: ClassJudgementsSchema,
      }),
      call('/school-years', { schema: z.array(SchoolYearSchema) }),
    ]);
    const year = years.find((y) => y.startsOn <= today && today <= y.endsOn) ?? years[0];
    const periods = year
      ? await call(`/school-years/${year.id}/periods`, { schema: z.array(PeriodSchema) })
      : [];
    return { enrollments, book, periods };
  }, [call, classId, subjectId, today]);

  const view = useMemo(() => {
    if (!data) return null;
    const period = data.periods.find((p) => p.id === periodId);
    const inPeriod = (d: string) => !period || (d >= period.startsOn && d <= period.endsOn);
    const judgements = data.book.judgements.filter((j) => inPeriod(j.date));
    const keys = new Map<string, Column>();
    for (const j of judgements)
      keys.set(`${j.date}|${j.kind}`, { key: `${j.date}|${j.kind}`, date: j.date, kind: j.kind });
    for (const c of extra) keys.set(c.key, c);
    const columns = [...keys.values()].sort(
      (a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind),
    );
    const students = data.enrollments.map((e) => ({ ...e.student, id: e.studentId })).sort(byName);
    const trendOf = (studentId: string) =>
      data.book.students.find((s) => s.studentId === studentId)?.trend ?? null;
    return { columns, students, judgements, trendOf };
  }, [data, periodId, extra]);

  const scale = data?.book.scale ?? [];
  const chosenByTeacher = data?.book.familyDailyJudgements === 'chosen';
  const legend = scale.map((c) => `${c.key} ${c.judgement}`).join(', ');

  async function save(studentId: string, column: Column, judgement: string) {
    const ok = await toast.run(
      () =>
        call('/judgements', {
          method: 'POST',
          body: {
            studentId,
            subjectId,
            date: column.date,
            kind: column.kind,
            judgement,
            visibleToFamily: visible,
          },
        }),
      `Giudizio registrato`,
    );
    if (ok) void reload();
    return ok;
  }

  /** A key of the scale saves at once and goes down; Enter saves what was typed. */
  async function onCellKey(e: KeyboardEvent<HTMLInputElement>, studentId: string, column: Column) {
    const cell = e.currentTarget;
    const move = (dr: number, dc: number) => {
      const r = Number(cell.dataset.r) + dr;
      const c = Number(cell.dataset.c) + dc;
      document.querySelector<HTMLInputElement>(`input[data-r="${r}"][data-c="${c}"]`)?.focus();
    };
    const choice = cell.value === '' ? scale.find((c) => c.key === e.key) : undefined;
    if (choice) {
      e.preventDefault();
      if (await save(studentId, column, choice.judgement)) move(1, 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const typed = cell.value.trim();
      if (typed && (await save(studentId, column, typed))) {
        cell.value = '';
        move(1, 0);
      }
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
        Vedi i giudizi delle materie che insegni in questa classe. La segreteria assegna le
        cattedre.
      </Empty>
    );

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
            <Stat label="Prove" value={view.columns.length} />
            <Stat label="Giudizi" value={view.judgements.filter((j) => !j.cancellation).length} />
          </div>
        ) : null}
      </div>

      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!view ? (
        <Loading />
      ) : (
        <Block
          title={`Giudizi di ${subjectName(subjectId)}`}
          hint="Con i giudizi non si fa la media: per ogni alunno conta l’andamento."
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
          <p className="label" id="judgement-keys" style={{ marginBottom: 10 }}>
            Premi un tasto nella cella per dare il giudizio: {legend}. Le frecce spostano tra le
            celle.
          </p>
          {chosenByTeacher && mine.includes(subjectId) ? (
            <Checkbox checked={visible} onChange={setVisible}>
              La famiglia vede i giudizi che registro adesso
            </Checkbox>
          ) : null}
          <Scroll>
            <table className="table dense">
              <caption className="sr-only">
                Giudizi di {subjectName(subjectId)} per alunno e prova
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky-col">
                    Alunno
                  </th>
                  {view.columns.map((c) => (
                    <th key={c.key} scope="col" className="c">
                      {formatDate(c.date).slice(0, 5)}
                      <br />
                      <span style={{ fontWeight: 400 }}>{GRADE_KIND_LABELS[c.kind]}</span>
                    </th>
                  ))}
                  <th scope="col">Ultimo giudizio</th>
                  <th scope="col">Andamento</th>
                </tr>
              </thead>
              <tbody>
                {view.students.map((s, r) => {
                  const own = view.judgements.filter((j) => j.studentId === s.id);
                  const trend = view.trendOf(s.id);
                  return (
                    <tr key={s.id}>
                      <th scope="row" className="sticky-col" style={{ whiteSpace: 'nowrap' }}>
                        <Link href={`/studenti/${s.id}`} style={{ color: 'inherit' }}>
                          {s.familyName} {s.givenName}
                        </Link>
                      </th>
                      {view.columns.map((c, ci) => {
                        const here = own.filter((j) => j.date === c.date && j.kind === c.kind);
                        const editable = mine.includes(subjectId);
                        return (
                          <td key={c.key} className="c">
                            <div
                              className="actions"
                              style={{ justifyContent: 'center', flexWrap: 'nowrap' }}
                            >
                              {here.map((j) => (
                                <button
                                  key={j.id}
                                  type="button"
                                  className="cellbtn"
                                  disabled={Boolean(j.cancellation) || j.teacherId !== me.user.id}
                                  onClick={() => setCancelling(j)}
                                  title={`${j.comment ?? ''} ${personName(j.teacherId)}`.trim()}
                                  aria-label={`${j.judgement}${j.cancellation ? ', annullato' : ''}: annulla il giudizio`}
                                >
                                  <JudgementChip
                                    judgement={j.judgement}
                                    low={j.rank === j.scaleSize}
                                    cancelled={Boolean(j.cancellation)}
                                  />
                                </button>
                              ))}
                              {editable && here.filter((j) => !j.cancellation).length === 0 ? (
                                <input
                                  className="cell"
                                  style={{ width: 52 }}
                                  data-r={r}
                                  data-c={ci}
                                  maxLength={60}
                                  autoComplete="off"
                                  aria-describedby="judgement-keys"
                                  aria-label={`Giudizio di ${s.familyName} ${s.givenName}, ${GRADE_KIND_LABELS[c.kind]} del ${formatDate(c.date)}`}
                                  onKeyDown={(e) => void onCellKey(e, s.id, c)}
                                />
                              ) : null}
                            </div>
                          </td>
                        );
                      })}
                      <td>
                        <strong>{trend?.latest ?? '—'}</strong>
                      </td>
                      <td>
                        {trend?.direction ? JUDGEMENT_DIRECTION_LABELS[trend.direction] : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
          {view.columns.length === 0 ? (
            <Empty title="Ancora nessun giudizio in questo periodo.">
              Crea una prova con «Nuova prova per tutti» e premi il tasto del giudizio nelle celle.
            </Empty>
          ) : null}
          <p className="label" style={{ marginTop: 10 }}>
            Un giudizio non si cancella: si annulla con un motivo, e resta visibile barrato. Clicca
            un giudizio che hai dato tu per annullarlo.
          </p>
        </Block>
      )}
      {cancelling ? (
        <CancelDialog
          title={`Annulla il giudizio «${cancelling.judgement}» del ${formatDate(cancelling.date)}`}
          hint="Il giudizio resta nel registro barrato, con il motivo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/judgements/${cancelling.id}/cancel`, { method: 'POST', body: { reason } }),
                'Giudizio annullato',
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
