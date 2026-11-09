'use client';

import {
  CreatedResponseSchema,
  EnrollmentHistorySchema,
  FamilyActSettingsSchema,
  PickupDelegationSchema,
  StudentConsentRequestSchema,
  StudentGuardiansSchema,
  StudentSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { fileOf, uploadAttachment } from '@/components/attachments';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  CONSENT_KIND_LABELS,
  END_REASON_LABELS,
  formatDate,
  formatInstant,
  todayIso,
} from '@/lib/format';
import { AnnualMinutesBlock } from './annual-minutes-block';
import { FamilyRequestsBlock } from './family-requests-block';

type Guardian = z.infer<typeof StudentGuardiansSchema>['guardians'][number] & {
  restore?: boolean;
};

const RELATIONS: Record<string, string> = {
  mother: 'Madre',
  father: 'Padre',
  legal_guardian: 'Tutore legale',
  other: 'Altro',
};

/**
 * The office's card of one student: personal data, the path through the school (never deleted),
 * class change, transfer or withdrawal, the student's own monte ore, family and authorised
 * people, forms and consents.
 */
export default function OfficeStudentPage() {
  const { id } = useParams<{ id: string }>();
  const { call, directory, reload: reloadDirectory } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [dialog, setDialog] = useState<'move' | 'leave' | 'guardian' | 'delegate' | null>(null);
  const [denying, setDenying] = useState<Guardian | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [students, history, family, delegations, consents, familyActs] = await Promise.all([
      call('/students', { schema: z.array(StudentSchema) }),
      call(`/students/${id}/enrollments`, { schema: EnrollmentHistorySchema }),
      call(`/students/${id}/guardians`, { schema: StudentGuardiansSchema }),
      call(`/students/${id}/pickup-delegations`, { schema: z.array(PickupDelegationSchema) }),
      // Every form the student was asked: trip authorisations, releases, consents.
      call(`/students/${id}/consent-requests`, { schema: z.array(StudentConsentRequestSchema) }),
      // Where the school takes the delegation (HYB-5): the office records only the paper form.
      call('/school/family-act-settings', { schema: FamilyActSettingsSchema }),
    ]);
    return {
      student: students.find((s) => s.id === id) ?? null,
      history,
      family,
      delegations,
      consents,
      delegatesOnPaper: familyActs.pickupDelegation !== 'register',
    };
  }, [call, id, today]);

  async function addGuardian(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const taxCode = String(f.get('taxCode') ?? '').trim();
    const email = String(f.get('email')).trim().toLowerCase();
    // A parent of another student is already a member: link them, do not add them twice.
    const known = directory?.members.find((m) => m.email === email && m.role === 'guardian');
    const ok = await toast.run(async () => {
      const userId =
        known?.userId ??
        (
          await call<{ userId: string }>('/members', {
            method: 'POST',
            body: {
              email,
              displayName: String(f.get('displayName')).trim(),
              role: 'guardian',
              ...(taxCode ? { taxCode } : {}),
            },
          })
        ).userId;
      await call('/guardianships', {
        method: 'POST',
        body: {
          studentId: id,
          userId,
          relationship: String(f.get('relationship')),
          canJustify: f.get('canJustify') === 'on',
          receivesCommunications: f.get('receivesCommunications') === 'on',
        },
      });
    }, 'Genitore collegato: entra con SPID o CIE con la sua email');
    if (ok) {
      form.reset();
      setDialog(null);
      reloadDirectory();
      void reload();
    }
  }

  async function linkAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = String(new FormData(form).get('email')).trim().toLowerCase();
    const ok = await toast.run(
      () => call(`/students/${id}/account`, { method: 'POST', body: { email } }),
      'Account collegato: lo studente entra con SPID o CIE con questa email',
    );
    if (ok) form.reset();
  }

  async function submit(action: () => Promise<unknown>, done: string) {
    const ok = await toast.run(action, done);
    if (ok) {
      setDialog(null);
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  if (!data.student) return <ErrorNote error="Studente non trovato." />;
  const s = data.student;
  const history = [...data.history].sort((a, b) => b.startsOn.localeCompare(a.startsOn));
  const current = history.find((h) => h.startsOn <= today && (!h.endsOn || h.endsOn >= today));
  const upcoming = history.find((h) => h.startsOn > today && !h.endsOn);
  const active = current ?? upcoming;
  const liveDelegations = data.delegations.filter(
    (d) => !d.cancellation && (!d.validTo || d.validTo >= today),
  );
  return (
    <>
      <PageHead
        crumbs={<Link href="/segreteria/studenti">Studenti</Link>}
        title={`${s.givenName} ${s.familyName}`}
        subtitle={
          current
            ? `${current.className}, iscritto dal ${formatDate(current.startsOn)}${current.endsOn ? `, fino al ${formatDate(current.endsOn)}` : ''}`
            : 'Non iscritto a nessuna classe oggi'
        }
        aside={
          <div className="actions">
            <Link className="btn line" href={`/studenti/${id}`}>
              Registro dello studente
            </Link>
            <button type="button" className="btn line" onClick={() => setDialog('move')}>
              {active ? 'Cambia classe' : 'Iscrivi a una classe'}
            </button>
            {active && !active.endsOn ? (
              <button type="button" className="btn line" onClick={() => setDialog('leave')}>
                Trasferimento o ritiro
              </button>
            ) : null}
          </div>
        }
      />
      <div className="cols">
        <Block title="Dati anagrafici">
          <dl className="props">
            <dt>Nome</dt>
            <dd>{s.givenName}</dd>
            <dt>Cognome</dt>
            <dd>{s.familyName}</dd>
            <dt>Nato il</dt>
            <dd>{formatDate(s.birthDate)}</dd>
            <dt>Classe</dt>
            <dd>{current?.className ?? '–'}</dd>
          </dl>
        </Block>
        <Block title="Percorso a scuola" hint="Non si cancella">
          {history.length === 0 ? (
            <p className="label" style={{ marginTop: 12 }}>
              Nessuna iscrizione: iscrivi lo studente con «Iscrivi a una classe».
            </p>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Anno</th>
                    <th scope="col">Classe</th>
                    <th scope="col">Periodo</th>
                    <th scope="col">Come è finita</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="num">{h.schoolYearLabel}</td>
                      <th scope="row">{h.className}</th>
                      <td className="num">
                        dal {formatDate(h.startsOn)}
                        {h.endsOn ? ` al ${formatDate(h.endsOn)}` : ''}
                      </td>
                      <td>
                        {h.endsOn ? (
                          <>
                            {END_REASON_LABELS[h.endReason ?? 'other']}
                            {h.destination ? `, verso ${h.destination}` : ''}
                          </>
                        ) : (
                          <span className="tag green">In corso</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </Block>
      </div>
      <AnnualMinutesBlock studentId={id} />
      <Block
        title="Account dello studente"
        hint="Per gli studenti che usano il registro: entrano con SPID o CIE, senza password"
      >
        <form className="form" style={{ marginTop: 12 }} onSubmit={linkAccount}>
          <label className="field">
            Email (quella dell’identità SPID o CIE dello studente)
            <input name="email" type="email" required />
          </label>
          <button type="submit" className="btn" style={{ width: 'fit-content' }}>
            Collega l’account
          </button>
        </form>
      </Block>
      <Block
        title="Famiglia e persone autorizzate"
        hint="Genitori e tutori entrano con SPID o CIE: non serve una password"
        action={
          <div className="actions">
            <button type="button" className="btn small line" onClick={() => setDialog('delegate')}>
              Aggiungi un delegato
            </button>
            <button type="button" className="btn small" onClick={() => setDialog('guardian')}>
              Aggiungi un genitore
            </button>
          </div>
        }
      >
        {data.family.isAdult ? (
          <p className="callout accent" style={{ marginTop: 12 }}>
            Studente maggiorenne dal {formatDate(data.family.adulthoodDate)}:{' '}
            {data.family.studentConsent
              ? `per sua scelta (${formatInstant(data.family.studentConsent.decidedAt)}) i genitori ${
                  data.family.studentConsent.record ? 'vedono' : 'non vedono'
                } il registro e ${
                  data.family.studentConsent.communications ? 'ricevono' : 'non ricevono'
                } le comunicazioni.`
              : 'i genitori vedono il registro secondo le regole della scuola.'}
          </p>
        ) : null}
        {data.family.guardians.length + liveDelegations.length === 0 ? (
          <Empty title="Nessun genitore collegato.">
            Collega i genitori con «Aggiungi un genitore»: entrano con SPID o CIE.
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  <th scope="col">Rapporto</th>
                  <th scope="col">Vede il registro</th>
                  <th scope="col">Può ritirarlo da scuola</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.family.guardians.map((g) => (
                  <tr key={g.guardianshipId}>
                    <th scope="row">{g.displayName}</th>
                    <td>{RELATIONS[g.relationship]}</td>
                    <td>
                      {g.accessDenied ? (
                        <>
                          <span className="tag red">No, escluso</span>
                          {g.accessDeniedReason ? (
                            <div className="label">{g.accessDeniedReason}</div>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <span className="tag green">Sì</span>
                          <div className="label">
                            {[
                              g.canJustify ? 'giustifica' : '',
                              g.receivesCommunications ? 'riceve le comunicazioni' : '',
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </div>
                        </>
                      )}
                    </td>
                    <td>{g.accessDenied ? 'No' : 'Sì'}</td>
                    <td className="r">
                      {g.accessDenied ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Ripristina l’accesso di ${g.displayName}`}
                          onClick={() => setDenying({ ...g, restore: true })}
                        >
                          Ripristina
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Escludi ${g.displayName} per decisione del giudice`}
                          onClick={() => setDenying(g)}
                        >
                          Escludi
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {liveDelegations.map((d) => (
                  <tr key={d.id}>
                    <th scope="row">
                      {d.delegateName}
                      <div className="label">
                        Documento {d.identityDocument}.{' '}
                        {d.paper
                          ? `Modulo firmato da ${
                              data.family.guardians.find((g) => g.userId === d.paper?.signedBy)
                                ?.displayName ?? 'un genitore'
                            } il ${formatDate(d.paper.signedOn)}`
                          : data.family.guardians.some((g) => g.userId === d.grantedBy)
                            ? 'Data nel registro dal genitore'
                            : 'Registrata dalla segreteria'}
                      </div>
                    </th>
                    <td>Delegato al ritiro</td>
                    <td>No</td>
                    <td>
                      Sì, dal {formatDate(d.validFrom)}
                      {d.validTo ? ` al ${formatDate(d.validTo)}` : ''}
                    </td>
                    <td className="r">
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Revoca la delega di ${d.delegateName}`}
                        onClick={() => setRevoking(d.id)}
                      >
                        Revoca
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>
      <FamilyRequestsBlock
        studentId={id}
        student={`${s.givenName} ${s.familyName}`}
        className={null}
        guardians={data.family.guardians}
      />
      <Block title="Moduli e consensi" hint="Chi ha risposto e quando">
        {data.consents.length === 0 ? (
          <p className="empty">
            Nessun modulo chiesto per lo studente. Uscite, liberatorie e consensi compaiono qui
            quando la scuola o un docente li invia.
          </p>
        ) : (
          <ul className="plain todo-list">
            {data.consents.map((c) => (
              <li key={c.requestId} className="todo">
                {c.answer === 'accepted' ? (
                  <span className="tag green">Accettato</span>
                ) : c.answer === 'refused' ? (
                  <span className="tag red">Rifiutato</span>
                ) : c.form.cancellation ? (
                  <span className="tag">Ritirato</span>
                ) : (
                  <span className="tag amber">In attesa</span>
                )}
                <div className="what">
                  {c.form.title}
                  {c.form.version > 1 ? ` (versione ${c.form.version})` : ''}
                  <small>
                    {CONSENT_KIND_LABELS[c.form.kind] ?? c.form.kind}
                    {c.respondedAt
                      ? `. ${c.respondentRole === 'self' ? 'Ha risposto lo studente' : `Ha risposto ${c.respondedByName ?? 'un genitore'}`} il ${formatInstant(c.respondedAt)}`
                      : c.form.deadline
                        ? `. Scadenza ${formatDate(c.form.deadline)}`
                        : ''}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Block>

      {dialog === 'guardian' ? (
        <Dialog title="Aggiungi un genitore o un tutore" onClose={() => setDialog(null)}>
          <form className="form" onSubmit={addGuardian}>
            <div className="form-row">
              <label className="field">
                Nome e cognome
                <input name="displayName" required maxLength={200} />
              </label>
              <SelectField
                label="Rapporto"
                name="relationship"
                options={Object.entries(RELATIONS)}
              />
            </div>
            <div className="form-row">
              <label className="field">
                Email (quella dell’identità SPID o CIE)
                <input name="email" type="email" required />
              </label>
              <label className="field">
                Codice fiscale
                <input name="taxCode" maxLength={16} />
              </label>
            </div>
            <Checkbox name="canJustify" defaultChecked>
              Può giustificare
            </Checkbox>
            <Checkbox name="receivesCommunications" defaultChecked>
              Riceve le comunicazioni
            </Checkbox>
            <button type="submit" className="btn" style={{ width: 'fit-content' }}>
              Collega il genitore
            </button>
          </form>
        </Dialog>
      ) : null}
      {dialog === 'delegate' && !data.delegatesOnPaper ? (
        <Dialog title="Delega al ritiro" onClose={() => setDialog(null)}>
          <p className="callout accent">
            La scuola raccoglie le deleghe al ritiro solo nel registro: la fa il genitore dalla sua
            area, alla voce «Deleghe». Per accettare anche il modulo di carta, cambia la scelta in
            Parametri › Deleghe, permessi e uscite della famiglia.
          </p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setDialog(null)}>
              Chiudi
            </button>
          </div>
        </Dialog>
      ) : null}
      {dialog === 'delegate' && data.delegatesOnPaper ? (
        <Dialog title="Delega al ritiro" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const validTo = String(f.get('validTo') ?? '');
              const scan = fileOf(f);
              // The paper form signed by a guardian (HYB-5): who signed it and when, and the
              // scan with the copy of the document, optional.
              void submit(async () => {
                const created = await call(`/students/${id}/pickup-delegations/paper`, {
                  method: 'POST',
                  body: {
                    delegateName: String(f.get('delegateName')).trim(),
                    identityDocument: String(f.get('identityDocument')).trim(),
                    validFrom: String(f.get('validFrom')),
                    ...(validTo ? { validTo } : {}),
                    signedBy: String(f.get('signedBy')),
                    signedOn: String(f.get('signedOn')),
                  },
                  schema: CreatedResponseSchema,
                });
                if (scan) await uploadAttachment(call, 'pickup_delegation', created.id, scan);
              }, 'Delega registrata');
            }}
          >
            <p className="label">
              Dal modulo di carta firmato da un genitore: chi può ritirare lo studente da scuola
              oltre ai genitori, con il documento di riconoscimento.
            </p>
            <div className="form-row">
              <SelectField
                label="Genitore che ha firmato"
                name="signedBy"
                required
                options={data.family.guardians
                  .filter((g) => !g.accessDenied)
                  .map((g) => ({ value: g.userId, label: g.displayName }))}
              />
              <DateField
                label="Data sul modulo"
                name="signedOn"
                required
                defaultValue={today}
                max={today}
              />
            </div>
            <label className="field">
              Nome e cognome del delegato
              <input name="delegateName" required minLength={3} maxLength={200} />
            </label>
            <label className="field">
              Documento di riconoscimento
              <input
                name="identityDocument"
                required
                minLength={3}
                maxLength={200}
                placeholder="Carta d’identità CA12345AB"
              />
            </label>
            <div className="form-row">
              <DateField label="Dal" name="validFrom" required defaultValue={today} />
              <DateField label="Al (facoltativo)" name="validTo" />
            </div>
            <label className="field">
              Scansione del modulo con la copia del documento (facoltativa)
              <input type="file" name="file" />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra la delega
            </button>
          </form>
        </Dialog>
      ) : null}
      {denying ? (
        <CancelDialog
          title={
            denying.restore
              ? `Ripristina l’accesso di ${denying.displayName}`
              : `Escludi ${denying.displayName}`
          }
          hint={
            denying.restore
              ? 'Torna a vedere il registro e a ricevere le comunicazioni.'
              : 'Per decisione del giudice: non vede più voti e assenze e non riceve le comunicazioni; i docenti non lo vedono più tra i genitori.'
          }
          confirm={denying.restore ? 'Ripristina' : 'Escludi'}
          label="Provvedimento (es. decreto del tribunale del …)"
          onClose={() => setDenying(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(
                  `/guardianships/${denying.guardianshipId}/${denying.restore ? 'restore-access' : 'deny-access'}`,
                  { method: 'POST', body: { reason } },
                ),
              denying.restore ? 'Accesso ripristinato' : 'Accesso tolto',
            );
            if (ok) {
              setDenying(null);
              void reload();
            }
          }}
        />
      ) : null}
      {revoking ? (
        <CancelDialog
          title="Revoca la delega al ritiro"
          confirm="Revoca"
          onClose={() => setRevoking(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/pickup-delegations/${revoking}/cancel`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Delega revocata',
            );
            if (ok) {
              setRevoking(null);
              void reload();
            }
          }}
        />
      ) : null}
      {dialog === 'move' ? (
        <Dialog
          title={active ? 'Cambia classe' : 'Iscrivi a una classe'}
          onClose={() => setDialog(null)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const classGroupId = String(f.get('classGroupId'));
              const from = String(f.get('from'));
              void submit(
                () =>
                  active
                    ? call(`/enrollments/${active.id}/class-change`, {
                        method: 'POST',
                        body: { classGroupId, from },
                      })
                    : call('/enrollments', {
                        method: 'POST',
                        body: { studentId: id, classGroupId, startsOn: from },
                      }),
                'Iscrizione aggiornata: voti e assenze restano con lo studente',
              );
            }}
          >
            {active ? (
              <p className="label">
                L’iscrizione alla {active.className} finisce il giorno prima: lo storico resta.
              </p>
            ) : null}
            <div className="form-row">
              <SelectField
                label={active ? 'Nuova classe' : 'Classe'}
                name="classGroupId"
                required
                options={(directory?.classes ?? [])
                  .filter((c) => c.id !== active?.classGroupId)
                  .map((c) => [c.id, c.name] as const)}
              />
              <DateField label="Dal" name="from" defaultValue={today} required />
            </div>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Conferma
            </button>
          </form>
        </Dialog>
      ) : null}
      {dialog === 'leave' && active ? (
        <Dialog title="Trasferimento o ritiro" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const destination = String(f.get('destination') ?? '').trim();
              const note = String(f.get('note') ?? '').trim();
              void submit(
                () =>
                  call(`/enrollments/${active.id}/end`, {
                    method: 'POST',
                    body: {
                      endsOn: String(f.get('endsOn')),
                      reason: String(f.get('reason')),
                      ...(destination ? { destination } : {}),
                      ...(note ? { note } : {}),
                    },
                  }),
                'Iscrizione chiusa: lo studente esce dalla classe dal giorno dopo',
              );
            }}
          >
            <p className="label">
              Lo studente resta nella {active.className} fino all’ultimo giorno indicato; voti,
              assenze e storico restano.
            </p>
            <fieldset className="stack tight" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">Motivo</legend>
              {(['transferred', 'withdrawn', 'other'] as const).map((r) => (
                <label key={r} className="check">
                  <input
                    type="radio"
                    name="reason"
                    value={r}
                    defaultChecked={r === 'transferred'}
                  />{' '}
                  {END_REASON_LABELS[r]}
                </label>
              ))}
            </fieldset>
            <div className="form-row">
              <DateField
                label="Ultimo giorno in classe"
                name="endsOn"
                defaultValue={today}
                required
              />
              <label className="field">
                Scuola di destinazione (per un trasferimento)
                <input name="destination" maxLength={300} />
              </label>
            </div>
            <label className="field">
              Nota (facoltativa)
              <input name="note" maxLength={1000} />
            </label>
            <button type="submit" className="btn danger" style={{ width: 'fit-content' }}>
              Chiudi l’iscrizione
            </button>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
