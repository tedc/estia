'use client';

import { EnvelopeSimpleIcon, PlusIcon, UserPlusIcon } from '@phosphor-icons/react';
import {
  ConvocationAnswerResultSchema,
  ConvokeResultSchema,
  EMPLOYMENT_KINDS,
  HIRING_ROLES,
  type HiringConvocation,
  type HiringPost,
  HiringPostSchema,
  HiringRankingSchema,
  HiringSettingsSchema,
} from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Block,
  ConfirmDialog,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  PageHead,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  addDays,
  CONVOCATION_MAIL_LABELS,
  CONVOCATION_STATE_LABELS,
  EMPLOYMENT_KIND_LABELS,
  formatDate,
  formatInstant,
  hours,
  ROLE_LABELS,
  todayIso,
} from '@/lib/format';
import { HiringSettingsBlock } from './hiring-settings-block';
import { RankingsBlock } from './rankings-block';

const STATE_TONE: Record<string, string> = {
  pending: 'amber',
  expired: 'red',
  accepted: 'green',
  refused: 'ink',
  withdrawn: 'ink',
};
const POST_STATUS: Record<HiringPost['status'], [string, string]> = {
  open: ['Da assegnare', 'amber'],
  filled: ['Assegnato', 'green'],
  cancelled: ['Annullato', 'ink'],
};

type Answering = { convocation: HiringConvocation; answer: 'accepted' | 'refused' };

/**
 * Graduatorie d'istituto and convocations of substitutes (PERS-9): the office imports the
 * rankings, opens a post, convokes the first aspirants in order by e-mail and records their
 * answers; an acceptance hires (account with the invitation, contract in the personal file,
 * protocol, cattedra).
 */
export default function HiringPage() {
  const { call, directory, className, subjectName } = useSession();
  const toast = useToast();
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [rankings, posts, settings] = await Promise.all([
      call('/hiring-rankings', { schema: z.array(HiringRankingSchema) }),
      call('/hiring-posts', { schema: z.array(HiringPostSchema) }),
      call('/school/hiring-settings', { schema: HiringSettingsSchema }),
    ]);
    return { rankings, posts, settings };
  }, [call]);
  const [classes, setClasses] = useState<{ classGroupId: string; subjectId: string }[]>([]);
  const [role, setRole] = useState<(typeof HIRING_ROLES)[number]>('teacher');
  const [pickClass, setPickClass] = useState('');
  const [pickSubject, setPickSubject] = useState('');
  const [answering, setAnswering] = useState<Answering | null>(null);
  const [cancelling, setCancelling] = useState<HiringPost | null>(null);
  const [withdrawing, setWithdrawing] = useState<HiringConvocation | null>(null);
  const [convoking, setConvoking] = useState<HiringPost | null>(null);

  async function createPost(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const body = {
      ranking: String(f.get('ranking')),
      role,
      employmentKind: String(f.get('employmentKind')),
      weeklyMinutes: Math.round(Number(String(f.get('hours')).replace(',', '.')) * 60),
      startsOn: String(f.get('startsOn')),
      endsOn: String(f.get('endsOn')),
      reason: String(f.get('reason') ?? '').trim(),
      classes: role === 'teacher' ? classes : [],
    };
    const ok = await toast.run(
      () => call('/hiring-posts', { method: 'POST', body }),
      'Posto aperto: ora convoca',
    );
    if (ok) {
      form.reset();
      setClasses([]);
      void reload();
    }
  }

  async function convoke(post: HiringPost) {
    try {
      const r = await call(`/hiring-posts/${post.id}/convoke`, {
        method: 'POST',
        body: {},
        schema: ConvokeResultSchema,
      });
      toast.ok(
        `${r.ids.length === 1 ? 'Convocato un aspirante' : `Convocati ${r.ids.length} aspiranti`}: rispondono entro ${formatInstant(r.respondBy)}`,
      );
      setConvoking(null);
      void reload();
    } catch (e) {
      toast.error(e);
    }
  }

  async function answer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!answering) return;
    const note = String(new FormData(e.currentTarget).get('note') ?? '').trim();
    try {
      const r = await call(`/hiring-convocations/${answering.convocation.id}/answer`, {
        method: 'POST',
        body: { answer: answering.answer, ...(note ? { note } : {}) },
        schema: ConvocationAnswerResultSchema,
      });
      toast.ok(
        answering.answer === 'accepted'
          ? `Assunzione registrata: contratto prot. ${r.protocolSignature}${r.invited ? ', invito all’accesso in partenza' : ''}`
          : 'Rinuncia registrata',
      );
      setAnswering(null);
      void reload();
    } catch (err) {
      toast.error(err);
    }
  }

  const rankings = data?.rankings ?? [];
  const posts = data?.posts ?? [];
  const open = posts.filter((p) => p.status === 'open');
  const waiting = posts.flatMap((p) => p.convocations).filter((c) => c.state === 'pending').length;

  return (
    <>
      <PageHead
        title="Graduatorie e convocazioni"
        subtitle="Supplenze dalle graduatorie d’istituto: si convoca in ordine di fascia e posizione, si registra la risposta, l’accettazione crea contratto, protocollo, accesso e cattedra."
        aside={
          data ? (
            <div className="stats">
              <Stat
                label="Posti da assegnare"
                value={open.length}
                tone={open.length ? 'amber' : undefined}
              />
              <Stat label="Risposte attese" value={waiting} />
            </div>
          ) : null
        }
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      <div className="cols">
        <div className="wide">
          {!data ? (
            <Loading />
          ) : posts.length === 0 ? (
            <Empty title="Nessun posto da assegnare.">
              Importa le graduatorie, poi apri un posto con il modulo qui accanto e convoca i primi
              aspiranti.
            </Empty>
          ) : (
            posts.map((p) => (
              <Block
                key={p.id}
                title={`${p.ranking}: ${ROLE_LABELS[p.role] ?? p.role}, ${hours(p.weeklyMinutes)} a settimana`}
                hint={
                  <>
                    Dal {formatDate(p.startsOn)} al {formatDate(p.endsOn)},{' '}
                    {(EMPLOYMENT_KIND_LABELS[p.employmentKind] ?? '').toLowerCase()}. {p.reason}
                    {p.classes.length
                      ? `. Cattedra: ${p.classes.map((c) => `${className(c.classGroupId)} ${subjectName(c.subjectId)}`).join(', ')}`
                      : ''}
                  </>
                }
                action={
                  <span className={`tag ${POST_STATUS[p.status][1]}`}>
                    {POST_STATUS[p.status][0]}
                  </span>
                }
              >
                {p.convocations.length === 0 ? (
                  <p className="empty">Nessun aspirante convocato: premi «Convoca».</p>
                ) : (
                  <table className="table" style={{ marginTop: 12 }}>
                    <thead>
                      <tr>
                        <th scope="col">Aspirante</th>
                        <th scope="col">Fascia e posizione</th>
                        <th scope="col">Convocazione</th>
                        <th scope="col">Stato</th>
                        <th scope="col">
                          <span className="sr-only">Azioni</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.convocations.map((c) => {
                        const answerable =
                          p.status !== 'cancelled' &&
                          (c.state === 'pending' || c.state === 'expired');
                        return (
                          <tr key={c.id}>
                            <th scope="row">
                              {c.displayName}
                              <br />
                              <small>{c.email}</small>
                            </th>
                            <td className="num">
                              {c.band}ª fascia, n. {c.position}
                            </td>
                            <td>
                              <EnvelopeSimpleIcon size={14} aria-hidden="true" />{' '}
                              {CONVOCATION_MAIL_LABELS[c.mail]}
                              <br />
                              <small>entro {formatInstant(c.respondBy)}</small>
                            </td>
                            <td>
                              <span className={`tag ${STATE_TONE[c.state] ?? ''}`}>
                                {CONVOCATION_STATE_LABELS[c.state] ?? c.state}
                              </span>
                              {c.protocolSignature ? (
                                <small> prot. {c.protocolSignature}</small>
                              ) : null}
                              {c.answerNote ? (
                                <>
                                  <br />
                                  <small>{c.answerNote}</small>
                                </>
                              ) : null}
                            </td>
                            <td>
                              {answerable ? (
                                <div className="actions">
                                  {p.status === 'open' && c.state === 'pending' ? (
                                    <button
                                      type="button"
                                      className="btn small accent"
                                      onClick={() =>
                                        setAnswering({ convocation: c, answer: 'accepted' })
                                      }
                                    >
                                      Accetta<span className="sr-only"> per {c.displayName}</span>
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    className="btn small line"
                                    onClick={() =>
                                      setAnswering({ convocation: c, answer: 'refused' })
                                    }
                                  >
                                    Rinuncia<span className="sr-only"> per {c.displayName}</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn small ghost"
                                    onClick={() => setWithdrawing(c)}
                                  >
                                    Ritira
                                    <span className="sr-only">
                                      {' '}
                                      la convocazione di {c.displayName}
                                    </span>
                                  </button>
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                {p.status === 'open' ? (
                  <div className="actions" style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn accent small"
                      onClick={() => setConvoking(p)}
                    >
                      <UserPlusIcon size={16} aria-hidden="true" />{' '}
                      {p.convocations.length ? 'Convoca i prossimi' : 'Convoca'}
                    </button>
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() => setCancelling(p)}
                    >
                      Annulla il posto
                    </button>
                  </div>
                ) : p.cancellationReason ? (
                  <p className="label">Annullato: {p.cancellationReason}</p>
                ) : null}
              </Block>
            ))
          )}
        </div>
        <div>
          <Block title="Nuovo posto">
            {!data ? (
              <Loading rows={5} />
            ) : rankings.length === 0 ? (
              <p className="empty">Prima importa almeno una graduatoria.</p>
            ) : (
              <form className="form" style={{ marginTop: 12 }} onSubmit={createPost}>
                <SelectField
                  label="Graduatoria"
                  name="ranking"
                  required
                  options={rankings.map((r) => [r.ranking, `${r.ranking} (${r.entries})`] as const)}
                />
                <SelectField
                  label="Ruolo"
                  value={role}
                  onChange={setRole}
                  options={HIRING_ROLES.map((r) => [r, ROLE_LABELS[r] ?? r] as const)}
                />
                <SelectField
                  label="Tipo di supplenza"
                  name="employmentKind"
                  defaultValue="short_term"
                  options={EMPLOYMENT_KINDS.filter((k) => k !== 'permanent').map(
                    (k) => [k, EMPLOYMENT_KIND_LABELS[k] ?? k] as const,
                  )}
                />
                <label className="field">
                  Ore settimanali
                  <input
                    name="hours"
                    inputMode="decimal"
                    pattern="[0-9]{1,2}([.,]5)?"
                    defaultValue="18"
                    required
                  />
                </label>
                <div className="form-row">
                  <DateField
                    label="Dal"
                    name="startsOn"
                    required
                    defaultValue={addDays(today, 1)}
                  />
                  <DateField label="Al" name="endsOn" required defaultValue={addDays(today, 30)} />
                </div>
                <label className="field">
                  Motivo (resta in segreteria, non va nell’email)
                  <input
                    name="reason"
                    minLength={3}
                    maxLength={500}
                    required
                    placeholder="Sostituzione del titolare assente"
                  />
                </label>
                {role === 'teacher' ? (
                  <fieldset className="field">
                    <legend>Cattedra (facoltativa)</legend>
                    {classes.length ? (
                      <ul className="plain stack tight">
                        {classes.map((c) => (
                          <li key={`${c.classGroupId}|${c.subjectId}`}>
                            {className(c.classGroupId)}, {subjectName(c.subjectId)}{' '}
                            <button
                              type="button"
                              className="btn ghost small"
                              onClick={() => setClasses(classes.filter((x) => x !== c))}
                            >
                              Togli
                              <span className="sr-only">
                                {' '}
                                {className(c.classGroupId)}, {subjectName(c.subjectId)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="form-row">
                      <SelectField
                        label="Classe"
                        value={pickClass || null}
                        onChange={setPickClass}
                        options={(directory?.classes ?? []).map((c) => [c.id, c.name] as const)}
                      />
                      <SelectField
                        label="Materia"
                        value={pickSubject || null}
                        onChange={setPickSubject}
                        options={(directory?.subjects ?? []).map((s) => [s.id, s.name] as const)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn line small"
                      style={{ width: 'fit-content' }}
                      disabled={!pickClass || !pickSubject}
                      onClick={() =>
                        setClasses([
                          ...classes.filter(
                            (c) => c.classGroupId !== pickClass || c.subjectId !== pickSubject,
                          ),
                          { classGroupId: pickClass, subjectId: pickSubject },
                        ])
                      }
                    >
                      <PlusIcon size={14} aria-hidden="true" /> Aggiungi la classe
                    </button>
                  </fieldset>
                ) : null}
                <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
                  Apri il posto
                </button>
              </form>
            )}
          </Block>
          {data ? (
            <>
              <RankingsBlock rankings={rankings} onImported={() => void reload()} />
              <HiringSettingsBlock
                key={JSON.stringify(data.settings)}
                settings={data.settings}
                onSaved={() => void reload()}
              />
            </>
          ) : null}
        </div>
      </div>
      {answering ? (
        <Dialog
          title={
            answering.answer === 'accepted'
              ? `Accettazione di ${answering.convocation.displayName}`
              : `Rinuncia di ${answering.convocation.displayName}`
          }
          onClose={() => setAnswering(null)}
        >
          <form className="form" onSubmit={answer}>
            {answering.answer === 'accepted' ? (
              <p className="callout">
                Si registrano il contratto nel fascicolo e nel protocollo, l’accesso al registro con
                l’invito a scegliere la password e la cattedra del posto.
              </p>
            ) : null}
            <label className="field">
              Come è arrivata la risposta (facoltativo)
              <input name="note" maxLength={500} placeholder="Email del 10/11, PEC, telefono…" />
            </label>
            <div className="actions">
              <button type="submit" className="btn accent">
                {answering.answer === 'accepted'
                  ? 'Registra l’accettazione'
                  : 'Registra la rinuncia'}
              </button>
              <button type="button" className="btn ghost" onClick={() => setAnswering(null)}>
                Indietro
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla il posto"
          hint="Le convocazioni senza risposta sono ritirate insieme al posto."
          confirm="Annulla il posto"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/hiring-posts/${cancelling.id}/cancel`, { method: 'POST', body: { reason } }),
              'Posto annullato',
            );
            if (ok) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
      {convoking ? (
        <ConfirmDialog
          title={
            convoking.convocations.length ? 'Convoca i prossimi aspiranti' : 'Convoca gli aspiranti'
          }
          confirm={convoking.convocations.length ? 'Convoca i prossimi' : 'Convoca gli aspiranti'}
          onClose={() => setConvoking(null)}
          onConfirm={() => convoke(convoking)}
        >
          <p>
            Il registro scrive a ciascuno dei prossimi aspiranti della graduatoria un’email di
            convocazione, che entra nel protocollo, con il termine per rispondere.
          </p>
          <p className="label">
            Una convocazione mandata non si cancella: si può solo ritirare, con un motivo.
          </p>
        </ConfirmDialog>
      ) : null}
      {withdrawing ? (
        <CancelDialog
          title={`Ritira la convocazione di ${withdrawing.displayName}`}
          confirm="Ritira"
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/hiring-convocations/${withdrawing.id}/withdraw`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Convocazione ritirata',
            );
            if (ok) {
              setWithdrawing(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
