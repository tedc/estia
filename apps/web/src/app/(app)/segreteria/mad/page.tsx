'use client';

import { DownloadSimpleIcon, EnvelopeSimpleIcon, UserPlusIcon } from '@phosphor-icons/react';
import {
  ConvokedMadSchema,
  EMPLOYMENT_KINDS,
  type MadApplication,
  MadApplicationSchema,
  type MadConvocation,
  MadSettingsViewSchema,
} from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  PageHead,
  Segmented,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  addDays,
  EMPLOYMENT_KIND_LABELS,
  formatDate,
  formatInstant,
  MAD_CONVOCATION_STATE_LABELS,
  MAD_MAIL_LABELS,
  MAD_STATE_LABELS,
  todayIso,
} from '@/lib/format';
import { MadSettingsBlock } from './mad-settings-block';

const STATE_TONE: Record<string, string> = {
  active: 'green',
  unconfirmed: 'amber',
  superseded: 'ink',
  expired: 'ink',
  erased: 'ink',
  lapsed: 'ink',
  cancelled: 'red',
};
const CONVOCATION_TONE: Record<string, string> = {
  pending: 'amber',
  expired: 'red',
  accepted: 'green',
  refused: 'ink',
  withdrawn: 'ink',
};

type Answering = { convocation: MadConvocation; name: string; answer: 'accepted' | 'refused' };

/**
 * Messe a disposizione (PERS-10): when a graduatoria is exhausted, the office of the personnel
 * looks for the valid offers of a classe di concorso or profile, reads titles and curriculum,
 * convokes some of them by e-mail with the school's deadline and records the answers.
 */
export default function MadPage() {
  const { call, download } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [post, setPost] = useState('');
  const [view, setView] = useState<'active' | 'all'>('active');
  const { data, error, reload } = useLoad(async () => {
    const query = new URLSearchParams({ state: view, ...(post ? { post } : {}) });
    const [applications, settings] = await Promise.all([
      call(`/mad/applications?${query}`, { schema: z.array(MadApplicationSchema) }),
      call('/school/mad-settings', { schema: MadSettingsViewSchema }),
    ]);
    return { applications, settings };
  }, [call, post, view]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [convoking, setConvoking] = useState(false);
  const [answering, setAnswering] = useState<Answering | null>(null);
  const [withdrawing, setWithdrawing] = useState<MadConvocation | null>(null);
  const [cancelling, setCancelling] = useState<MadApplication | null>(null);

  const applications = data?.applications ?? [];
  const active = applications.filter((a) => a.state === 'active');
  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  };

  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPicked(new Set());
    setPost(String(new FormData(e.currentTarget).get('post') ?? '').trim());
  }

  async function convoke(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const r = await call('/mad/convocations', {
        method: 'POST',
        schema: ConvokedMadSchema,
        body: {
          applicationIds: [...picked],
          post: String(f.get('post')),
          employmentKind: String(f.get('employmentKind')),
          weeklyMinutes: Math.round(Number(String(f.get('hours')).replace(',', '.')) * 60),
          startsOn: String(f.get('startsOn')),
          endsOn: String(f.get('endsOn')),
        },
      });
      toast.ok(
        `${r.ids.length === 1 ? 'Convocata una persona' : `Convocate ${r.ids.length} persone`}: rispondono entro ${formatInstant(r.respondBy)}`,
      );
      setConvoking(false);
      setPicked(new Set());
      void reload();
    } catch (err) {
      toast.error(err);
    }
  }

  async function answer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!answering) return;
    const note = String(new FormData(e.currentTarget).get('note') ?? '').trim();
    const ok = await toast.run(
      () =>
        call(`/mad/convocations/${answering.convocation.id}/answer`, {
          method: 'POST',
          body: { answer: answering.answer, ...(note ? { note } : {}) },
        }),
      answering.answer === 'accepted' ? 'Accettazione registrata' : 'Rinuncia registrata',
    );
    if (ok) {
      setAnswering(null);
      void reload();
    }
  }

  return (
    <>
      <PageHead
        title="Messe a disposizione"
        subtitle="Quando la graduatoria è esaurita: le disponibilità arrivate dal modulo pubblico, protocollate e conservate per il tempo deciso dalla scuola."
        aside={
          data ? (
            <div className="stats">
              <Stat label={post ? `Valide per ${post}` : 'Valide'} value={active.length} />
              <Stat label="Conservate per" value={`${data.settings.retentionMonths} mesi`} />
            </div>
          ) : null
        }
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      <div className="cols">
        <div className="wide">
          <Block
            title="Cerca"
            action={
              <Segmented
                label="Quali"
                value={view}
                onChange={setView}
                options={[
                  ['active', 'Valide'],
                  ['all', 'Tutte'],
                ]}
              />
            }
          >
            <form className="form-row" style={{ marginTop: 12 }} onSubmit={search}>
              <label className="field">
                Classe di concorso o profilo
                <input name="post" defaultValue={post} placeholder="A-12, ADSS, CS" />
              </label>
              <button type="submit" className="btn line" style={{ alignSelf: 'end' }}>
                Cerca
              </button>
            </form>
          </Block>
          {!data ? (
            <Loading />
          ) : applications.length === 0 ? (
            <Empty title="Nessuna messa a disposizione.">
              {data.settings.open
                ? 'Prova un’altra classe di concorso, o guarda anche quelle non più valide.'
                : 'Il modulo pubblico è chiuso: la presidenza lo apre dalle scelte della scuola qui accanto.'}
            </Empty>
          ) : (
            <>
              {picked.size ? (
                <div className="callout" style={{ marginTop: 12 }}>
                  <div style={{ flex: 1 }}>
                    {picked.size === 1 ? 'Una persona scelta' : `${picked.size} persone scelte`}
                  </div>
                  <button
                    type="button"
                    className="btn small accent"
                    onClick={() => setConvoking(true)}
                  >
                    <UserPlusIcon size={16} aria-hidden="true" /> Convoca
                  </button>
                </div>
              ) : null}
              {applications.map((a) => (
                <Block
                  key={a.id}
                  title={
                    a.state === 'erased'
                      ? `Dati cancellati (${a.posts.join(', ')})`
                      : `${a.familyName} ${a.givenName}`
                  }
                  hint={
                    <>
                      {a.posts.join(', ')}
                      {a.protocolSignature ? `, prot. ${a.protocolSignature}` : ''}
                      {a.retainUntil ? `, valida fino al ${formatDate(a.retainUntil)}` : ''}
                    </>
                  }
                  action={
                    <>
                      {a.duplicateTaxCode ? (
                        <span
                          className="tag red"
                          title="Un’altra messa a disposizione valida ha lo stesso codice fiscale con un’altra email: verifica chi è chi."
                        >
                          Codice fiscale doppio
                        </span>
                      ) : null}{' '}
                      <span className={`tag ${STATE_TONE[a.state] ?? ''}`}>
                        {MAD_STATE_LABELS[a.state] ?? a.state}
                      </span>
                    </>
                  }
                >
                  {a.state !== 'erased' ? (
                    <div style={{ marginTop: 8 }}>
                      <p className="label">
                        {a.taxCode}
                        {a.birthDate ? `, nata/o il ${formatDate(a.birthDate)}` : ''} · {a.email}
                        {a.phone ? ` · ${a.phone}` : ''}
                      </p>
                      <p className="doc">{a.qualifications}</p>
                      {a.experience ? <p className="doc">{a.experience}</p> : null}
                      {a.cancellationReason ? (
                        <p className="label">Annullata: {a.cancellationReason}</p>
                      ) : null}
                    </div>
                  ) : null}
                  {a.convocations.length ? (
                    <table className="table" style={{ marginTop: 12 }}>
                      <thead>
                        <tr>
                          <th scope="col">Posto</th>
                          <th scope="col">Convocazione</th>
                          <th scope="col">Stato</th>
                          <th scope="col">
                            <span className="sr-only">Azioni</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {a.convocations.map((c) => (
                          <tr key={c.id}>
                            <th scope="row">
                              {c.post}, {c.weeklyMinutes / 60} ore
                              <br />
                              <small>
                                dal {formatDate(c.startsOn)} al {formatDate(c.endsOn)}
                              </small>
                            </th>
                            <td>
                              <EnvelopeSimpleIcon size={14} aria-hidden="true" />{' '}
                              {MAD_MAIL_LABELS[c.mail]}
                              <br />
                              <small>entro {formatInstant(c.respondBy)}</small>
                            </td>
                            <td>
                              <span className={`tag ${CONVOCATION_TONE[c.state] ?? ''}`}>
                                {MAD_CONVOCATION_STATE_LABELS[c.state] ?? c.state}
                              </span>
                              {c.answerNote ? (
                                <>
                                  <br />
                                  <small>{c.answerNote}</small>
                                </>
                              ) : null}
                            </td>
                            <td>
                              {c.state === 'pending' || c.state === 'expired' ? (
                                <div className="actions">
                                  <button
                                    type="button"
                                    className="btn small accent"
                                    onClick={() =>
                                      setAnswering({
                                        convocation: c,
                                        name: `${a.givenName} ${a.familyName}`,
                                        answer: 'accepted',
                                      })
                                    }
                                  >
                                    Accetta
                                  </button>
                                  <button
                                    type="button"
                                    className="btn small line"
                                    onClick={() =>
                                      setAnswering({
                                        convocation: c,
                                        name: `${a.givenName} ${a.familyName}`,
                                        answer: 'refused',
                                      })
                                    }
                                  >
                                    Rinuncia
                                  </button>
                                  <button
                                    type="button"
                                    className="btn small ghost"
                                    onClick={() => setWithdrawing(c)}
                                  >
                                    Ritira
                                  </button>
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                  <div className="actions" style={{ marginTop: 12 }}>
                    {a.state === 'active' ? (
                      <Checkbox checked={picked.has(a.id)} onChange={(on) => toggle(a.id, on)}>
                        Da convocare
                      </Checkbox>
                    ) : null}
                    {a.curriculum && !a.confirmedAt ? (
                      <span className="tag amber">Curriculum in quarantina fino alla conferma</span>
                    ) : a.curriculum ? (
                      <button
                        type="button"
                        className="btn small line"
                        onClick={() =>
                          void download(
                            `/mad/applications/${a.id}/curriculum`,
                            a.curriculum?.filename ?? 'curriculum',
                          ).catch((e: unknown) => toast.error(e))
                        }
                      >
                        <DownloadSimpleIcon size={14} aria-hidden="true" /> Curriculum
                      </button>
                    ) : null}
                    {a.state === 'active' || a.state === 'unconfirmed' ? (
                      <button
                        type="button"
                        className="btn small ghost"
                        onClick={() => setCancelling(a)}
                      >
                        Annulla
                      </button>
                    ) : null}
                  </div>
                </Block>
              ))}
            </>
          )}
        </div>
        <div>
          {data ? (
            <MadSettingsBlock
              key={JSON.stringify(data.settings)}
              settings={data.settings}
              onSaved={() => void reload()}
            />
          ) : (
            <Loading rows={6} />
          )}
        </div>
      </div>
      {convoking ? (
        <Dialog title="Convoca per un posto" onClose={() => setConvoking(false)}>
          <form className="form" onSubmit={convoke}>
            <p className="callout">
              Ogni persona riceve un’email con il posto e la scadenza (
              {data?.settings.responseHours ?? 24} ore). Il motivo del posto non va nell’email.
            </p>
            <label className="field">
              Classe di concorso o profilo
              <input name="post" required defaultValue={post} placeholder="A-12" />
            </label>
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
              <DateField label="Dal" name="startsOn" required defaultValue={addDays(today, 1)} />
              <DateField label="Al" name="endsOn" required defaultValue={addDays(today, 30)} />
            </div>
            <div className="actions">
              <button type="submit" className="btn accent">
                Convoca
              </button>
              <button type="button" className="btn ghost" onClick={() => setConvoking(false)}>
                Indietro
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
      {answering ? (
        <Dialog
          title={
            answering.answer === 'accepted'
              ? `Accettazione di ${answering.name}`
              : `Rinuncia di ${answering.name}`
          }
          onClose={() => setAnswering(null)}
        >
          <form className="form" onSubmit={answer}>
            {answering.answer === 'accepted' ? (
              <p className="callout">
                Il contratto si registra poi nel fascicolo del personale, come per le graduatorie.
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
      {withdrawing ? (
        <CancelDialog
          title="Ritira la convocazione"
          confirm="Ritira"
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/mad/convocations/${withdrawing.id}/withdraw`, {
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
      {cancelling ? (
        <CancelDialog
          title={`Annulla la messa a disposizione di ${cancelling.givenName} ${cancelling.familyName}`}
          hint="Resta registrata con il motivo; il protocollo non cambia."
          confirm="Annulla"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/mad/applications/${cancelling.id}/cancel`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Messa a disposizione annullata',
            );
            if (ok) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
