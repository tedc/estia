'use client';

import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import {
  FINAL_GRADE_SCALE,
  PeriodSchema,
  RecomputeScrutinyResultSchema,
  ReligionJudgementSettingsViewSchema,
  type Scrutiny,
  ScrutinySchema,
  ScrutinySummarySchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { z } from 'zod';
import { CollegialSignaturesPanel } from '@/components/collegial-signatures';
import { Checkbox, SelectField } from '@/components/fields';
import { ReportCardDialog } from '@/components/report-card';
import { ReportCardReceiptsBlock } from '@/components/report-card-receipts';
import { ScrutinyMinutes, ScrutinyOutcomes } from '@/components/scrutiny-outcomes';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { messageOf } from '@/lib/api';
import { formatAverage, formatInstant, RELIGION_LABELS } from '@/lib/format';

/**
 * The scrutiny board: averages computed by the API when it opened (and again when the chair
 * recalculates them), proposals written in the cell, behaviour, final average and credit; the
 * coordinator or the presidenza closes it.
 */
export default function ScrutinyPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, can, directory } = useSession();
  const toast = useToast();
  const [chosen, setChosen] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const schoolYearId = directory?.classes.find((c) => c.id === classId)?.schoolYearId ?? '';

  const { data, error, reload } = useLoad(async () => {
    const [list, periods] = await Promise.all([
      call(`/classes/${classId}/scrutinies`, { schema: z.array(ScrutinySummarySchema) }),
      schoolYearId
        ? call(`/school-years/${schoolYearId}/periods`, { schema: z.array(PeriodSchema) })
        : Promise.resolve([]),
    ]);
    const current = chosen ?? list[list.length - 1]?.id ?? null;
    const board = current ? await call(`/scrutinies/${current}`, { schema: ScrutinySchema }) : null;
    return { list, periods, board };
  }, [call, classId, chosen, schoolYearId]);

  async function open(periodId: string) {
    const ok = await toast.run(
      () => call('/scrutinies', { method: 'POST', body: { periodId, classGroupId: classId } }),
      'Scrutinio aperto: le medie sono calcolate da adesso',
    );
    if (ok) void reload();
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const periodName = (id: string) => data.periods.find((p) => p.id === id)?.name ?? 'Periodo';
  const openable = data.periods.filter((p) => !data.list.some((s) => s.periodId === p.id));

  return (
    <>
      <div className="actions" style={{ marginTop: 18, justifyContent: 'space-between' }}>
        {/* The scrutiny on screen is pressed: said, not only drawn (WCAG 1.3.1, 4.1.2). */}
        {data.list.length > 0 ? (
          <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <legend className="sr-only">Scrutinio da mostrare</legend>
            {data.list.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`btn small ${s.id === data.board?.id ? '' : 'line'}`}
                aria-pressed={s.id === data.board?.id}
                onClick={() => setChosen(s.id)}
              >
                {periodName(s.periodId)}
                {s.isFinal ? ', finale' : ''}
                {s.closedAt ? ' (chiuso)' : ''}
              </button>
            ))}
          </fieldset>
        ) : (
          <span />
        )}
        {(can.office || can.coordinator) && openable.length > 0 ? (
          <div className="actions">
            {openable.map((p) => (
              <button
                key={p.id}
                type="button"
                className="btn small line"
                onClick={() => void open(p.id)}
              >
                Apri lo scrutinio del {p.name.toLowerCase()}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {!data.board ? (
        <Empty title="Nessuno scrutinio aperto per questa classe.">
          {data.periods.length === 0
            ? 'Prima la segreteria inserisce i periodi dell’anno (trimestre, pentamestre).'
            : can.office || can.coordinator
              ? 'Aprilo con il pulsante qui sopra: le medie si calcolano al momento dell’apertura.'
              : 'Lo apre il coordinatore di classe o la presidenza.'}
        </Empty>
      ) : (
        <>
          <Board
            board={data.board}
            title={periodName(data.board.periodId)}
            onChanged={() => void reload()}
            onClose={() => setClosing(true)}
            canClose={can.office || can.coordinator}
          />
          <ScrutinyOutcomes
            key={`${data.board.id}-${data.board.closedAt ?? ''}`}
            scrutinyId={data.board.id}
          />
          {data.board.closedAt ? (
            <CollegialSignaturesPanel
              key={`${data.board.id}-board`}
              path={`/scrutinies/${data.board.id}/board`}
              paperKind="scrutiny_board_paper"
              title="Firme del tabellone"
            />
          ) : (
            <p className="label no-print" style={{ marginTop: 12 }}>
              Il tabellone si firma, nel registro o su carta, dopo la chiusura dello scrutinio.
            </p>
          )}
          <ScrutinyMinutes
            scrutinyId={data.board.id}
            title={`Verbale dello scrutinio, ${periodName(data.board.periodId).toLowerCase()}`}
          />
          {data.board.closedAt ? (
            <ReportCardReceiptsBlock
              key={`receipts-${data.board.id}`}
              scrutinyId={data.board.id}
              title={`Pagella del ${periodName(data.board.periodId).toLowerCase()}`}
            />
          ) : null}
        </>
      )}
      {closing && data.board ? (
        <CloseDialog
          board={data.board}
          onClose={() => setClosing(false)}
          onDone={() => {
            setClosing(false);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

function Board({
  board,
  title,
  onChanged,
  onClose,
  canClose,
}: {
  board: Scrutiny;
  title: string;
  onChanged: () => void;
  onClose: () => void;
  canClose: boolean;
}) {
  const { call, personName } = useSession();
  const toast = useToast();
  const [card, setCard] = useState<{
    studentId: string;
    givenName: string;
    familyName: string;
  } | null>(null);
  const closed = Boolean(board.closedAt);
  const withReligion = board.students.some((s) => s.religion);
  const { data: judgements } = useLoad(
    () =>
      withReligion && !closed
        ? call('/school/religion-judgement-settings', {
            schema: ReligionJudgementSettingsViewSchema,
          })
        : Promise.resolve(null),
    [call, withReligion, closed],
  );
  const total = board.students.length * board.subjects.length;
  const proposed = board.students.reduce(
    (n, s) => n + s.grades.filter((g) => g.proposedGrade !== null).length,
    0,
  );
  const recomputedAt = board.students
    .flatMap((s) => s.grades.map((g) => g.recomputedAt))
    .reduce<string | null>((last, at) => (at && (!last || at > last) ? at : last), null);

  async function recompute() {
    try {
      const result = await call(`/scrutinies/${board.id}/recompute`, {
        method: 'POST',
        body: {},
        schema: RecomputeScrutinyResultSchema,
      });
      toast.ok(
        result.changed === 0
          ? 'Proposte ricalcolate: nessun voto nuovo o annullato dall’apertura'
          : `Proposte ricalcolate: ${result.changed} cambiate${
              result.keptByHand
                ? `, ${result.keptByHand} restano come le ha scritte il docente`
                : ''
            }`,
      );
      onChanged();
    } catch (e) {
      toast.error(e);
    }
  }

  const scale = board.gradeScale ?? FINAL_GRADE_SCALE;
  /** Saves a cell; the API's refusal comes back as the cell's error, not only in the toast. */
  async function save(path: string, body: unknown): Promise<string | null> {
    try {
      await call(path, { method: 'POST', body });
    } catch (e) {
      return messageOf(e);
    }
    toast.ok('Proposta salvata');
    onChanged();
    return null;
  }

  return (
    <Block
      title={`Tabellone, ${title.toLowerCase()}${board.isFinal ? ' (finale)' : ''}`}
      hint={
        closed
          ? `Chiuso il ${formatInstant(board.closedAt ?? '')} da ${personName(board.closedBy ?? '')}`
          : recomputedAt
            ? `Proposte modificabili fino alla chiusura; ricalcolate il ${formatInstant(recomputedAt)}`
            : 'Proposte modificabili fino alla chiusura'
      }
      action={
        <div className="actions">
          <div className="stats">
            <Stat label="Proposte" value={proposed} of={total} />
          </div>
          {!closed && canClose ? (
            <button
              type="button"
              className="btn small line no-print"
              onClick={() => void recompute()}
              title="Ricalcola medie e proposte con i voti messi o annullati dopo l’apertura"
            >
              <ArrowsClockwiseIcon size={14} aria-hidden="true" /> Ricalcola le proposte
            </button>
          ) : null}
          {!closed && canClose ? (
            <button type="button" className="btn small accent" onClick={onClose}>
              Chiudi lo scrutinio
            </button>
          ) : null}
          <button type="button" className="btn small line no-print" onClick={() => window.print()}>
            Stampa
          </button>
        </div>
      }
    >
      <Scroll>
        <table className="table dense">
          <caption className="sr-only">
            Tabellone dello scrutinio: media e proposta per materia
          </caption>
          <thead>
            <tr>
              <th scope="col" className="sticky-col">
                Studente
              </th>
              {board.subjects.map((s) => (
                <th
                  key={s.id}
                  scope="col"
                  className="c"
                  style={{ whiteSpace: 'normal', minWidth: 74 }}
                >
                  {s.name}
                </th>
              ))}
              {withReligion ? (
                <th scope="col" className="c" style={{ whiteSpace: 'normal', minWidth: 120 }}>
                  Religione o alternativa
                </th>
              ) : null}
              <th scope="col" className="c">
                Comport.
              </th>
              <th scope="col" className="r">
                Media
              </th>
              {board.isFinal ? (
                <th scope="col" className="r">
                  Credito
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {board.students.map((st, r) => (
              <tr key={st.studentId}>
                <th scope="row" className="sticky-col" style={{ whiteSpace: 'nowrap' }}>
                  <Link href={`/studenti/${st.studentId}`} style={{ color: 'inherit' }}>
                    {st.familyName} {st.givenName}
                  </Link>
                  {closed ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      aria-label={`Pagella di ${st.familyName} ${st.givenName}`}
                      onClick={() => setCard(st)}
                    >
                      Pagella
                    </button>
                  ) : null}
                </th>
                {board.subjects.map((sub, c) => {
                  const g = st.grades.find((x) => x.subjectId === sub.id);
                  return (
                    <td key={sub.id} className="c">
                      <div className="label num" title="Media del periodo">
                        <span className="sr-only">media </span>
                        {formatAverage(g?.average)}
                      </div>
                      {closed ? (
                        <strong
                          className={
                            g?.proposedGrade !== null && (g?.proposedGrade ?? 10) < 6
                              ? 'red-text'
                              : undefined
                          }
                        >
                          <span className="sr-only">voto </span>
                          {g?.proposedGrade ?? '–'}
                        </strong>
                      ) : (
                        <BoardCell
                          row={r}
                          col={c}
                          scale={scale}
                          saved={g?.proposedGrade ?? null}
                          low={g?.proposedGrade !== null && (g?.proposedGrade ?? 10) < 6}
                          label={`Proposta di ${sub.name} per ${st.familyName} ${st.givenName}, media ${formatAverage(g?.average)}`}
                          onSave={(grade) =>
                            save(`/scrutinies/${board.id}/grades`, {
                              studentId: st.studentId,
                              subjectId: sub.id,
                              grade,
                            })
                          }
                        />
                      )}
                    </td>
                  );
                })}
                {withReligion ? (
                  <td className="c">
                    <ReligionCell
                      scrutinyId={board.id}
                      student={st}
                      closed={closed}
                      scale={judgements?.scale ?? null}
                      onChanged={onChanged}
                    />
                  </td>
                ) : null}
                <td className="c">
                  {closed ? (
                    <strong>
                      <span className="sr-only">voto </span>
                      {st.behaviourGrade ?? '–'}
                    </strong>
                  ) : (
                    <BoardCell
                      row={r}
                      col={board.subjects.length}
                      scale={scale}
                      saved={st.behaviourGrade}
                      label={`Comportamento di ${st.familyName} ${st.givenName}`}
                      onSave={(grade) =>
                        save(`/scrutinies/${board.id}/behaviour`, {
                          studentId: st.studentId,
                          grade,
                        })
                      }
                    />
                  )}
                </td>
                <td className="r">
                  <strong
                    className={
                      st.finalAverage !== null && st.finalAverage < 6 ? 'red-text' : undefined
                    }
                  >
                    {formatAverage(st.finalAverage)}
                  </strong>
                </td>
                {board.isFinal ? <td className="r num">{st.credit ?? '–'}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <p className="label" style={{ marginTop: 10 }}>
        Sopra ogni proposta c’è la media del periodo calcolata dal registro. Scrivi la proposta, un
        voto intero da {scale.min} a {scale.max}, e premi Invio. Le frecce in su e in giù cambiano
        riga; a sinistra e a destra muovono dentro il valore e passano alla cella accanto solo
        dall’inizio o dalla fine. Media finale e credito li calcola il registro. I voti messi dopo
        l’apertura entrano solo quando chi presiede il consiglio ricalcola le proposte; quelle già
        scritte dal docente le tiene o le sostituisce secondo la scelta della scuola (Parametri ›
        Scrutini).
        {withReligion
          ? ' Religione e attività alternativa hanno un giudizio, fuori dalla media: lo scrive il loro docente.'
          : ''}
      </p>
      {card ? (
        <ReportCardDialog
          scrutinyId={board.id}
          studentId={card.studentId}
          title={`Pagella di ${card.givenName} ${card.familyName}`}
          onClose={() => setCard(null)}
        />
      ) : null}
    </Block>
  );
}

/**
 * The judgement of religion or of the alternative activity: chosen from the school's scale by the
 * teacher of the student's religion or alternative group (the API says who may).
 */
function ReligionCell({
  scrutinyId,
  student,
  closed,
  scale,
  onChanged,
}: {
  scrutinyId: string;
  student: Scrutiny['students'][number];
  closed: boolean;
  scale: readonly string[] | null;
  onChanged: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const religion = student.religion;
  const name = `${student.familyName} ${student.givenName}`;
  if (!religion)
    return (
      <span className="label" title="Non si avvale né della religione né dell’attività alternativa">
        –<span className="sr-only">nessun giudizio</span>
      </span>
    );
  const kind = RELIGION_LABELS[religion.kind] ?? 'Giudizio';
  if (closed || !scale)
    return (
      <>
        <div className="label">{kind}</div>
        <strong>{religion.judgement ?? '–'}</strong>
      </>
    );
  const voices =
    religion.judgement && !scale.includes(religion.judgement)
      ? [...scale, religion.judgement]
      : scale;
  return (
    <SelectField
      label={`${kind}, giudizio di ${name}`}
      hideLabel
      hint={kind}
      options={voices.map((v) => [v, v] as const)}
      value={religion.judgement}
      placeholder="Giudizio…"
      onChange={async (judgement) => {
        if (judgement === religion.judgement) return;
        const ok = await toast.run(
          () =>
            call(`/scrutinies/${scrutinyId}/religion-judgements`, {
              method: 'POST',
              body: { studentId: student.studentId, judgement },
            }),
          'Giudizio salvato',
        );
        if (ok) onChanged();
      }}
    />
  );
}

function CloseDialog({
  board,
  onClose,
  onDone,
}: {
  board: Scrutiny;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [upper, setUpper] = useState<string[]>([]);
  return (
    <Dialog title="Chiudi lo scrutinio" onClose={onClose} wide>
      <p>Dopo la chiusura le proposte diventano voti e non si modificano più.</p>
      {board.isFinal ? (
        <fieldset style={{ border: 0, padding: 0, margin: '14px 0' }}>
          <legend className="label">
            Studenti a cui il consiglio dà il punteggio più alto della fascia di credito
          </legend>
          <div className="tags" style={{ marginTop: 8 }}>
            {board.students.map((s) => (
              <div key={s.studentId} style={{ width: 'calc(50% - 4px)' }}>
                <Checkbox
                  checked={upper.includes(s.studentId)}
                  onChange={(on) =>
                    setUpper((u) => (on ? [...u, s.studentId] : u.filter((x) => x !== s.studentId)))
                  }
                >
                  {s.familyName} {s.givenName}
                </Checkbox>
              </div>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="actions" style={{ marginTop: 14 }}>
        <button
          type="button"
          className="btn accent"
          onClick={async () => {
            if (
              await toast.run(
                () =>
                  call(`/scrutinies/${board.id}/close`, {
                    method: 'POST',
                    body: { upperBandStudentIds: upper },
                  }),
                'Scrutinio chiuso',
              )
            )
              onDone();
          }}
        >
          Chiudi lo scrutinio
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Non ancora
        </button>
      </div>
    </Dialog>
  );
}

/**
 * A cell of the board: a whole grade of the API's scale. A value out of the scale, or one the
 * API refuses, is not saved and does not move on: the cell says why, next to it (A11Y-9).
 * Enter saves and goes down; up and down change row; left and right move inside the value and
 * change cell only from its start or its end.
 */
function BoardCell({
  row,
  col,
  scale,
  saved,
  low = false,
  label,
  onSave,
}: {
  row: number;
  col: number;
  scale: { min: number; max: number };
  saved: number | null;
  low?: boolean;
  label: string;
  /** Resolves with the API's message when refused, `null` when saved. */
  onSave: (grade: number) => Promise<string | null>;
}) {
  const [error, setError] = useState<string | null>(null);
  const sending = useRef<number | null>(null);
  const errorId = useId();
  const outOfScale = `Scrivi un voto intero da ${scale.min} a ${scale.max}`;

  /** `true` when the value is fine as it is: saved now, unchanged or empty. */
  async function commit(input: HTMLInputElement): Promise<boolean> {
    const text = input.value.trim();
    if (text === '') {
      setError(null);
      return true;
    }
    const v = Number(text);
    if (!/^\d{1,2}$/.test(text) || v < scale.min || v > scale.max) {
      setError(outOfScale);
      return false;
    }
    // Enter saves and moves on, and leaving the cell would save the same value again.
    if (v === saved || v === sending.current) {
      setError(null);
      return true;
    }
    sending.current = v;
    const refused = await onSave(v);
    if (refused !== null) sending.current = null;
    setError(refused);
    return refused === null;
  }
  const move = (dr: number, dc: number) =>
    document
      .querySelector<HTMLInputElement>(`input[data-sr="${row + dr}"][data-sc="${col + dc}"]`)
      ?.focus();
  async function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? 0;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (await commit(input)) move(1, 0);
      else input.select();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1, 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1, 0);
    } else if (e.key === 'ArrowRight' && start === end && end === input.value.length) {
      e.preventDefault();
      move(0, 1);
    } else if (e.key === 'ArrowLeft' && start === end && start === 0) {
      e.preventDefault();
      move(0, -1);
    }
  }
  return (
    <>
      <input
        className="cell"
        style={{ width: 46, color: low && !error ? 'var(--red)' : undefined }}
        inputMode="numeric"
        defaultValue={saved ?? ''}
        key={`${saved}`}
        data-sr={row}
        data-sc={col}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onKeyDown={(e) => void onKeyDown(e)}
        onBlur={(e) => void commit(e.currentTarget)}
      />
      {error ? (
        // `role="alert"`: Invio leaves the focus on the cell, so the reader says the error now
        // instead of waiting for the description to be read again.
        <span id={errorId} className="cell-error" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}
