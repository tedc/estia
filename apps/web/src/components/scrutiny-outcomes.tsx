'use client';

import {
  DEFERRED_OUTCOMES,
  FINAL_OUTCOMES,
  MinutesVersionSchema,
  type ScrutinyBoard,
  ScrutinyBoardSchema,
  ScrutinyDebtSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { formatAverage, formatInstant, OUTCOME_LABELS, todayIso } from '@/lib/format';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Dialog, ErrorNote, Loading, Scroll } from './ui';
import { useLoad } from './use-load';

type Row = ScrutinyBoard['students'][number];

const VALIDITY: Record<string, string> = {
  ok: 'Anno valido',
  at_risk: 'Vicino al limite di assenze',
  over_limit: 'Oltre il limite di assenze',
  unknown: 'Validità da verificare',
};

/**
 * The final scrutinio after the grades: the outcome of each student (with the debts of a
 * suspended judgement), then, once closed, the September recovery tests and the deferred
 * outcome. The API proposes, the council decides.
 */
export function ScrutinyOutcomes({ scrutinyId }: { scrutinyId: string }) {
  const { call } = useSession();
  const [deciding, setDeciding] = useState<Row | null>(null);
  const [completing, setCompleting] = useState<Row | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/scrutinies/${scrutinyId}/board`, { schema: ScrutinyBoardSchema }),
    [call, scrutinyId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  if (!data.isFinal) return null;
  const closed = Boolean(data.closedAt);
  const subject = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? 'Materia';
  return (
    <Block
      title="Esiti"
      hint={
        closed
          ? 'Scrutinio chiuso: per il giudizio sospeso, le prove di settembre'
          : 'Il registro propone, il consiglio decide'
      }
    >
      <Scroll>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Studente</th>
              <th scope="col" className="r">
                Media
              </th>
              <th scope="col">Validità</th>
              <th scope="col">Proposta</th>
              <th scope="col">Esito</th>
              <th scope="col" className="r">
                Azioni
              </th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.studentId}>
                <th scope="row">
                  {s.familyName} {s.givenName}
                </th>
                <td className="r num">{formatAverage(s.finalAverage)}</td>
                <td>
                  <span
                    className={`tag ${s.validity === 'over_limit' ? 'red' : s.validity === 'at_risk' ? 'amber' : ''}`}
                  >
                    {VALIDITY[s.validity]}
                  </span>
                </td>
                <td className="label">
                  {s.proposedOutcome ? OUTCOME_LABELS[s.proposedOutcome] : 'Mancano voti'}
                </td>
                <td>
                  {s.outcome ? (
                    <>
                      <strong>{OUTCOME_LABELS[s.outcome]}</strong>
                      {s.debtSubjectIds.length > 0 ? (
                        <div className="label">
                          Carenze: {s.debtSubjectIds.map(subject).join(', ')}
                        </div>
                      ) : null}
                      {s.deferredOutcome ? (
                        <div className="label">
                          Dopo settembre: {OUTCOME_LABELS[s.deferredOutcome]}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <span className="tag amber">Da decidere</span>
                  )}
                </td>
                <td className="r">
                  {!closed ? (
                    <button
                      type="button"
                      className="btn small line"
                      aria-label={`Decidi l’esito di ${s.familyName} ${s.givenName}`}
                      onClick={() => setDeciding(s)}
                    >
                      Decidi
                    </button>
                  ) : s.outcome === 'suspended_judgement' && !s.deferredOutcome ? (
                    <button
                      type="button"
                      className="btn small line"
                      aria-label={`Recupero ed esito finale di ${s.familyName} ${s.givenName}`}
                      onClick={() => setCompleting(s)}
                    >
                      Recupero ed esito finale
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      {deciding ? (
        <DecideDialog
          scrutinyId={scrutinyId}
          board={data}
          row={deciding}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null);
            void reload();
          }}
        />
      ) : null}
      {completing ? (
        <CompleteDialog
          scrutinyId={scrutinyId}
          row={completing}
          onClose={() => setCompleting(null)}
          onDone={() => {
            setCompleting(null);
            void reload();
          }}
        />
      ) : null}
    </Block>
  );
}

function DecideDialog({
  scrutinyId,
  board,
  row,
  onClose,
  onDone,
}: {
  scrutinyId: string;
  board: ScrutinyBoard;
  row: Row;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [outcome, setOutcome] = useState<(typeof FINAL_OUTCOMES)[number]>(
    row.outcome ?? row.proposedOutcome ?? 'admitted',
  );
  const grade = (id: string) => row.grades.find((g) => g.subjectId === id)?.grade ?? null;
  return (
    <Dialog title={`Esito di ${row.givenName} ${row.familyName}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const motivation = String(f.get('motivation') ?? '').trim();
          const ok = await toast.run(
            () =>
              call(`/scrutinies/${scrutinyId}/outcomes`, {
                method: 'POST',
                body: {
                  studentId: row.studentId,
                  outcome,
                  ...(motivation ? { motivation } : {}),
                  debts:
                    outcome === 'suspended_judgement'
                      ? f.getAll('debt').map((subjectId) => {
                          const note = String(f.get(`note-${subjectId}`) ?? '').trim();
                          return { subjectId: String(subjectId), ...(note ? { note } : {}) };
                        })
                      : [],
                },
              }),
            'Esito registrato',
          );
          if (ok) onDone();
        }}
      >
        {row.proposedOutcome ? (
          <p className="label">Proposta dai voti: {OUTCOME_LABELS[row.proposedOutcome]}.</p>
        ) : null}
        <label className="field">
          Esito
          <select value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
            {FINAL_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABELS[o]}
              </option>
            ))}
          </select>
        </label>
        {outcome === 'suspended_judgement' ? (
          <fieldset className="stack tight" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">Carenze (le materie insufficienti)</legend>
            {board.subjects.map((s) => {
              const g = grade(s.id);
              return (
                <div key={s.id} className="form-row" style={{ alignItems: 'center' }}>
                  <label className="check">
                    <input
                      type="checkbox"
                      name="debt"
                      value={s.id}
                      defaultChecked={g !== null && g < 6}
                    />{' '}
                    {s.name} {g !== null ? `(${g})` : ''}
                  </label>
                  <input
                    name={`note-${s.id}`}
                    className="input small"
                    aria-label={`Indicazioni per il recupero di ${s.name}`}
                    placeholder="Indicazioni per il recupero"
                    maxLength={2000}
                  />
                </div>
              );
            })}
          </fieldset>
        ) : null}
        <label className="field">
          Motivazione (obbligatoria per la non ammissione)
          <textarea name="motivation" maxLength={4000} />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Registra l’esito
        </button>
      </form>
    </Dialog>
  );
}

function CompleteDialog({
  scrutinyId,
  row,
  onClose,
  onDone,
}: {
  scrutinyId: string;
  row: Row;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call(`/students/${row.studentId}/debts`, { schema: z.array(ScrutinyDebtSchema) }).then((d) =>
        d.filter((x) => x.scrutinyId === scrutinyId),
      ),
    [call, row.studentId, scrutinyId],
  );
  const today = todayIso();
  return (
    <Dialog title={`Recupero di ${row.givenName} ${row.familyName}`} wide onClose={onClose}>
      {error ? <ErrorNote error={error} /> : null}
      {!data ? (
        <Loading />
      ) : (
        <div className="stack">
          <ul className="plain todo-list">
            {data.map((d) => (
              <li key={d.id} className="todo">
                <div className="what">
                  {d.subjectName}: voto {d.grade}
                  <small>{d.note ?? ''}</small>
                </div>
                {d.recovery ? (
                  <span className={`tag ${d.recovery.grade < 6 ? 'red' : 'green'}`}>
                    Prova: {d.recovery.grade}
                  </span>
                ) : (
                  <form
                    className="actions"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      if (
                        await toast.run(
                          () =>
                            call('/recovery-results', {
                              method: 'POST',
                              body: {
                                debtId: d.id,
                                heldOn: String(f.get('heldOn')),
                                grade: Number(f.get('grade')),
                              },
                            }),
                          'Prova di recupero registrata',
                        )
                      )
                        void reload();
                    }}
                  >
                    <input
                      type="date"
                      name="heldOn"
                      className="input small"
                      defaultValue={today}
                      max={today}
                      aria-label={`Data della prova di ${d.subjectName}`}
                      required
                    />
                    <input
                      type="number"
                      name="grade"
                      min={1}
                      max={10}
                      className="input small"
                      style={{ width: 70 }}
                      aria-label={`Voto della prova di ${d.subjectName}`}
                      required
                    />
                    <button type="submit" className="btn small">
                      Registra
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const motivation = String(f.get('motivation') ?? '').trim();
              const ok = await toast.run(
                () =>
                  call(`/scrutinies/${scrutinyId}/completions`, {
                    method: 'POST',
                    body: {
                      studentId: row.studentId,
                      outcome: String(f.get('outcome')),
                      decidedOn: String(f.get('decidedOn')),
                      upperBand: f.get('upperBand') === 'on',
                      ...(motivation ? { motivation } : {}),
                    },
                  }),
                'Esito finale registrato',
              );
              if (ok) onDone();
            }}
          >
            <h3 className="label" style={{ fontWeight: 600 }}>
              Esito dopo le prove
            </h3>
            <div className="form-row">
              <label className="field">
                Esito
                <select name="outcome">
                  {DEFERRED_OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {OUTCOME_LABELS[o]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Deciso il
                <input type="date" name="decidedOn" defaultValue={today} max={today} required />
              </label>
            </div>
            <label className="check">
              <input type="checkbox" name="upperBand" /> Credito nella parte alta della fascia
            </label>
            <label className="field">
              Motivazione (obbligatoria per la non ammissione)
              <textarea name="motivation" maxLength={4000} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra l’esito finale
            </button>
          </form>
        </div>
      )}
    </Dialog>
  );
}

/** The minutes of the scrutinio: a first draft from its data, versions, approval. */
export function ScrutinyMinutes({ scrutinyId }: { scrutinyId: string }) {
  const { call, personName } = useSession();
  const toast = useToast();
  const [text, setText] = useState('');
  const { data, error, reload } = useLoad(
    () => call(`/scrutinies/${scrutinyId}/minutes`, { schema: z.array(MinutesVersionSchema) }),
    [call, scrutinyId],
  );
  const latest = data ? [...data].sort((a, b) => b.version - a.version)[0] : null;
  useEffect(() => setText(latest?.body ?? ''), [latest?.body]);
  async function act(path: string, done: string, body: unknown = {}) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) void reload();
  }
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const approved = Boolean(latest?.approvedAt);
  return (
    <Block
      title="Verbale dello scrutinio"
      hint={
        latest
          ? `Versione ${latest.version} di ${personName(latest.createdBy)}, ${formatInstant(latest.createdAt)}${approved ? ', approvata' : ''}`
          : 'Ancora da scrivere'
      }
    >
      {!latest ? (
        <button
          type="button"
          className="btn"
          style={{ marginTop: 12 }}
          onClick={() =>
            void act(`/scrutinies/${scrutinyId}/minutes`, 'Bozza del verbale preparata')
          }
        >
          Prepara la bozza dai dati dello scrutinio
        </button>
      ) : (
        <>
          <label className="field" style={{ marginTop: 12 }}>
            Testo del verbale
            <textarea
              value={text}
              readOnly={approved}
              onChange={(e) => setText(e.target.value)}
              style={{ minHeight: 260, fontFamily: 'var(--serif)', fontSize: 15 }}
            />
          </label>
          {!approved ? (
            <div className="actions" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn"
                disabled={text.trim() === latest.body.trim() || text.trim().length < 10}
                onClick={() =>
                  void act(`/scrutinies/${scrutinyId}/minutes`, 'Nuova versione del verbale', {
                    body: text.trim(),
                  })
                }
              >
                Salva una nuova versione
              </button>
              <button
                type="button"
                className="btn accent"
                disabled={text.trim() !== latest.body.trim()}
                onClick={() =>
                  void act(
                    `/scrutinies/${scrutinyId}/minutes/${latest.version}/approve`,
                    'Verbale approvato',
                  )
                }
              >
                Approva il verbale
              </button>
            </div>
          ) : null}
        </>
      )}
    </Block>
  );
}
