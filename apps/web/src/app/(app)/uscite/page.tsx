'use client';

import {
  CreatedResponseSchema,
  FIELD_TRIP_KINDS,
  type FieldTrip,
  FieldTripSchema,
  FieldTripSummarySchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { addDays, FIELD_TRIP_KIND_LABELS, formatDate, ordinal, todayIso } from '@/lib/format';
import { CommitmentSettingsBlock } from './commitment-settings-block';
import { commitmentText, TripListSheet } from './trip-list-sheet';

/**
 * Uscite didattiche and viaggi d'istruzione: a teacher of the classes proposes, the presidenza
 * approves, the families authorise from their phone, the office issues the payment notices. The
 * students who go are out of class, not absent; the companions' hours are covered.
 */
export default function TripsPage() {
  const { call, myClasses, className, school, can } = useSession();
  const { year } = useCurrentYear();
  const [open, setOpen] = useState<string | null>(null);
  const [proposing, setProposing] = useState(false);
  // The list for the agency and the coach (HYB-2), printed on its own.
  const [printing, setPrinting] = useState<FieldTrip | null>(null);
  useEffect(() => {
    if (printing) printSheet();
  }, [printing]);
  const { data, error, reload } = useLoad(async () => {
    const lists = await Promise.all(
      myClasses.map((c) =>
        call(`/classes/${c.id}/field-trips`, { schema: z.array(FieldTripSummarySchema) }).catch(
          () => [],
        ),
      ),
    );
    return [...new Map(lists.flat().map((t) => [t.id, t])).values()].sort((a, b) =>
      a.startsOn.localeCompare(b.startsOn),
    );
  }, [call, myClasses]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const today = todayIso();
  const coming = data.filter((t) => !t.cancellation && t.endsOn >= today);
  const past = data.filter((t) => t.cancellation || t.endsOn < today);
  const toApprove = coming.filter((t) => !t.approvedAt).length;

  return (
    <>
      <PageHead
        title="Uscite e viaggi"
        subtitle="Proposta, approvazione, autorizzazioni delle famiglie, accompagnatori e pagamenti"
        aside={
          <div className="actions">
            <div className="stats">
              <Stat label="In programma" value={coming.length} />
              <Stat label="Da approvare" value={toApprove} tone={toApprove ? 'amber' : undefined} />
            </div>
            <button
              type="button"
              className="btn"
              disabled={!year}
              onClick={() => setProposing(true)}
            >
              Proponi un’uscita
            </button>
          </div>
        }
      />
      <div className="cols">
        <Block title="In programma" hint={`${coming.length}`}>
          {coming.length === 0 ? (
            <Empty title="Nessuna uscita in programma.">
              Proponi un’uscita per le tue classi con «Proponi un’uscita».
            </Empty>
          ) : (
            <ul className="plain todo-list">
              {coming.map((t) => (
                <li
                  key={t.id}
                  className="todo"
                  style={t.id === open ? { background: 'var(--hover)' } : undefined}
                >
                  <div className="what">
                    <button
                      type="button"
                      className="cellbtn"
                      aria-current={t.id === open ? 'true' : undefined}
                      onClick={() => setOpen(t.id)}
                      style={{ textAlign: 'left', fontWeight: 600 }}
                    >
                      {t.title}
                    </button>
                    <small>
                      {FIELD_TRIP_KIND_LABELS[t.kind]}, {t.destination}, {formatDate(t.startsOn)}
                      {t.endsOn !== t.startsOn ? `–${formatDate(t.endsOn)}` : ''}.{' '}
                      {t.classGroupIds.map(className).join(', ')}
                    </small>
                  </div>
                  {t.approvedAt ? (
                    <span className="tag green">Approvata</span>
                  ) : (
                    <span className="tag amber">Da approvare</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {past.length > 0 ? (
            <p className="label" style={{ marginTop: 12 }}>
              Passate o annullate: {past.map((t) => t.title).join(', ')}
            </p>
          ) : null}
        </Block>
        <div className="wide">
          {open ? (
            <TripDetail
              key={open}
              id={open}
              onChanged={() => void reload()}
              onPrint={(trip) => setPrinting({ ...trip })}
            />
          ) : (
            <p className="empty" style={{ marginTop: 32 }}>
              Apri un’uscita per vedere partecipanti, autorizzazioni e accompagnatori.
            </p>
          )}
        </div>
      </div>
      {can.presidenza ? <CommitmentSettingsBlock onChanged={() => void reload()} /> : null}
      {printing ? (
        <TripListSheet school={school.schoolName} trip={printing} className={className} />
      ) : null}
      {proposing && year ? (
        <Dialog title="Proponi un’uscita" wide onClose={() => setProposing(false)}>
          <ProposeForm
            schoolYearId={year.id}
            onDone={(id) => {
              setProposing(false);
              setOpen(id);
              void reload();
            }}
          />
        </Dialog>
      ) : null}
    </>
  );
}

function ProposeForm({
  schoolYearId,
  onDone,
}: {
  schoolYearId: string;
  onDone: (id: string) => void;
}) {
  const { call, myClasses } = useSession();
  const toast = useToast();
  const [kind, setKind] = useState<(typeof FIELD_TRIP_KINDS)[number]>('outing');
  const start = addDays(todayIso(), 14);
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const startsOn = String(f.get('startsOn'));
        const endsOn = String(f.get('endsOn') || startsOn);
        const num = (k: string) => (String(f.get(k) ?? '') ? { [k]: Number(f.get(k)) } : {});
        let id = '';
        const ok = await toast.run(async () => {
          id = (
            await call('/field-trips', {
              method: 'POST',
              schema: CreatedResponseSchema,
              body: {
                schoolYearId,
                kind,
                title: String(f.get('title')).trim(),
                destination: String(f.get('destination')).trim(),
                startsOn,
                endsOn,
                ...(startsOn === endsOn ? { ...num('fromSlot'), ...num('toSlot') } : {}),
                classGroupIds: f.getAll('classGroupIds').map(String),
              },
            })
          ).id;
        }, 'Uscita proposta: la approva la presidenza');
        if (ok) onDone(id);
      }}
    >
      <div className="form-row">
        <SelectField
          label="Tipo"
          value={kind}
          onChange={setKind}
          options={FIELD_TRIP_KINDS.map((k) => [k, FIELD_TRIP_KIND_LABELS[k] ?? k] as const)}
        />
        <label className="field">
          Titolo
          <input
            name="title"
            required
            minLength={3}
            maxLength={200}
            placeholder="Visita al Museo Egizio"
          />
        </label>
      </div>
      <label className="field">
        Destinazione
        <input name="destination" required minLength={2} maxLength={300} />
      </label>
      <div className="form-row">
        <DateField label="Dal" name="startsOn" required defaultValue={start} min={todayIso()} />
        <DateField label="Al (vuoto = un giorno)" name="endsOn" min={todayIso()} />
        <label className="field">
          Dalla ora (un giorno solo, facoltativo)
          <input type="number" name="fromSlot" min={1} max={12} />
        </label>
        <label className="field">
          Alla ora
          <input type="number" name="toSlot" min={1} max={12} />
        </label>
      </div>
      <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 6 }}>
          Classi che partono (gli studenti diventano partecipanti)
        </legend>
        {myClasses.map((c, i) => (
          <Checkbox key={c.id} name="classGroupIds" value={c.id} defaultChecked={i === 0}>
            {c.name}
          </Checkbox>
        ))}
      </fieldset>
      <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
        Proponi
      </button>
    </form>
  );
}

function TripDetail({
  id,
  onChanged,
  onPrint,
}: {
  id: string;
  onChanged: () => void;
  onPrint: (trip: FieldTrip) => void;
}) {
  const { call, can, directory, className, me } = useSession();
  const toast = useToast();
  const [dialog, setDialog] = useState<'ask' | 'companion' | 'cancel' | null>(null);
  const [signing, setSigning] = useState<FieldTrip['companions'][number] | null>(null);
  const [removing, setRemoving] = useState<{
    path: string;
    title: string;
    confirm: string;
    done: string;
  } | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/field-trips/${id}`, { schema: FieldTripSchema }),
    [call, id],
  );
  async function act(path: string, done: string, body: unknown = {}) {
    const ok = await toast.run(() => call(path, { method: 'POST', body }), done);
    if (ok) {
      setDialog(null);
      setRemoving(null);
      void reload();
      onChanged();
    }
    return ok;
  }
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const t = data;
  const accepted = t.participants.filter((p) => p.authorisation === 'accepted').length;
  const refused = t.participants.filter((p) => p.authorisation === 'refused').length;
  const pending = t.participants.length - accepted - refused;
  const teachers = (directory?.members ?? []).filter(
    (m) => m.role === 'teacher' && !t.companions.some((c) => c.teacherId === m.userId),
  );

  return (
    <Block
      title={t.title}
      hint={`${t.destination}, ${formatDate(t.startsOn)}${t.endsOn !== t.startsOn ? `–${formatDate(t.endsOn)}` : ''}${t.fromSlot ? `, dalla ${ordinal(t.fromSlot)} alla ${ordinal(t.toSlot ?? t.fromSlot)} ora` : ''}`}
    >
      {t.cancellation ? (
        <p className="callout red" style={{ marginTop: 12 }}>
          Annullata: {t.cancellation.reason}
        </p>
      ) : null}
      <div className="stats" style={{ marginTop: 14 }}>
        <Stat label="Autorizzati" value={accepted} of={t.participants.length} tone="green" />
        <Stat label="Non autorizzati" value={refused} tone={refused ? 'red' : undefined} />
        <Stat label="Senza risposta" value={pending} tone={pending ? 'amber' : undefined} />
        <Stat
          label="Accompagnatori"
          value={t.companions.length}
          of={t.requiredCompanions}
          tone={t.companions.length < t.requiredCompanions ? 'red' : undefined}
        />
        {t.committedCompanions !== undefined ? (
          <Stat
            label="Obbligo di vigilanza"
            value={t.committedCompanions}
            of={t.companions.length}
            tone={t.committedCompanions < t.companions.length ? 'amber' : 'green'}
          />
        ) : null}
      </div>
      <p className="label" style={{ marginTop: 6 }}>
        Uno ogni {t.studentsPerCompanion} studenti autorizzati. Classi:{' '}
        {t.classGroupIds.map(className).join(', ')}.
      </p>
      {!t.cancellation ? (
        <div className="actions" style={{ marginTop: 12 }}>
          {!t.approvedAt && can.presidenza ? (
            <button
              type="button"
              className="btn accent"
              onClick={() => void act(`/field-trips/${id}/approve`, 'Uscita approvata')}
            >
              Approva
            </button>
          ) : null}
          {!t.consentFormId ? (
            <button type="button" className="btn" onClick={() => setDialog('ask')}>
              Chiedi l’autorizzazione alle famiglie
            </button>
          ) : (
            <span className="tag accent">Autorizzazione chiesta</span>
          )}
          <button type="button" className="btn line" onClick={() => setDialog('companion')}>
            Aggiungi un accompagnatore
          </button>
          <button type="button" className="btn line" onClick={() => onPrint(t)}>
            Elenco per l’agenzia
          </button>
          {can.has('payments.manage') ? (
            <Link className="btn line" href="/segreteria/pagamenti">
              Avvisi di pagamento
            </Link>
          ) : null}
          <button type="button" className="btn ghost" onClick={() => setDialog('cancel')}>
            Annulla l’uscita
          </button>
        </div>
      ) : null}
      {t.companions.length > 0 ? (
        <ul className="plain todo-list" style={{ marginTop: 12 }} aria-label="Accompagnatori">
          {t.companions.map((c) => {
            const editable = !t.cancellation && !t.approvedAt;
            const mine = c.teacherId === me.user.id;
            return (
              <li key={c.id} className="todo">
                <span className={`tag ${c.commitment?.where ? 'green' : 'amber'}`}>
                  {c.commitment?.where ? 'Impegno preso' : 'Impegno da prendere'}
                </span>
                <div className="what">
                  {c.displayName}
                  <small>{commitmentText(c)}</small>
                </div>
                <span className="actions">
                  {editable && mine && c.commitment?.askInRegister ? (
                    <button
                      type="button"
                      className="btn small accent"
                      onClick={() =>
                        void act(
                          `/trip-companions/${c.id}/commitment`,
                          'Hai assunto l’obbligo di vigilanza',
                        )
                      }
                    >
                      Assumo l’obbligo di vigilanza
                    </button>
                  ) : null}
                  {editable && mine && c.commitment?.where === 'register' ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      onClick={() =>
                        setRemoving({
                          path: `/trip-companions/${c.id}/commitment/withdraw`,
                          title: 'Ritira l’impegno di vigilanza',
                          confirm: 'Ritira l’impegno',
                          done: 'Impegno ritirato',
                        })
                      }
                    >
                      Ritira l’impegno
                    </button>
                  ) : null}
                  {editable && can.office && c.commitment?.signOnPaper ? (
                    <button
                      type="button"
                      className="btn small line"
                      aria-label={`Foglio firmato da ${c.displayName}`}
                      onClick={() => setSigning(c)}
                    >
                      Foglio firmato
                    </button>
                  ) : null}
                  {editable && can.office && c.paperCommitment ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      aria-label={`Annulla il foglio di ${c.displayName}`}
                      onClick={() =>
                        setRemoving({
                          path: `/trip-companions/${c.id}/paper-commitment/cancel`,
                          title: `Annulla il foglio firmato da ${c.displayName}`,
                          confirm: 'Annulla il foglio',
                          done: 'Foglio annullato',
                        })
                      }
                    >
                      Annulla il foglio
                    </button>
                  ) : null}
                  {editable ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      aria-label={`Togli l’accompagnatore ${c.displayName}`}
                      onClick={() =>
                        setRemoving({
                          path: `/trip-companions/${c.id}/cancel`,
                          title: `${c.displayName} non accompagna più`,
                          confirm: 'Togli l’accompagnatore',
                          done: 'Accompagnatore tolto',
                        })
                      }
                    >
                      Togli
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {t.commitment?.beforeApproval && !t.approvedAt ? (
        <p className="label" style={{ marginTop: 6 }}>
          La presidenza approva quando gli accompagnatori richiesti hanno assunto l’obbligo di
          vigilanza{t.commitment.channel === 'paper' ? ' sul foglio firmato' : ''}.
        </p>
      ) : null}
      <Scroll style={{ marginTop: 12 }}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Partecipante</th>
              <th scope="col">Autorizzazione</th>
              <th scope="col" className="r">
                Azioni
              </th>
            </tr>
          </thead>
          <tbody>
            {[...t.participants]
              .sort(
                (a, b) =>
                  a.familyName.localeCompare(b.familyName, 'it') ||
                  a.givenName.localeCompare(b.givenName, 'it'),
              )
              .map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    {p.familyName} {p.givenName}
                  </th>
                  <td>
                    {p.authorisation === 'accepted' ? (
                      <span className="tag green">Autorizzato</span>
                    ) : p.authorisation === 'refused' ? (
                      <span className="tag red">Non autorizzato</span>
                    ) : (
                      <span className="tag amber">
                        {t.consentFormId ? 'In attesa' : 'Da chiedere'}
                      </span>
                    )}
                  </td>
                  <td className="r">
                    {!t.cancellation ? (
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Non partecipa: ${p.familyName} ${p.givenName}`}
                        onClick={() =>
                          setRemoving({
                            path: `/trip-participants/${p.id}/cancel`,
                            title: `${p.givenName} ${p.familyName} non partecipa`,
                            confirm: 'Togli dai partecipanti',
                            done: 'Partecipante tolto',
                          })
                        }
                      >
                        Non partecipa
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Scroll>

      {dialog === 'ask' ? (
        <Dialog title="Chiedi l’autorizzazione alle famiglie" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void act(`/field-trips/${id}/authorisation`, 'Richiesta inviata alle famiglie', {
                body: String(f.get('body')).trim(),
                deadline: String(f.get('deadline')),
              });
            }}
          >
            <label className="field">
              Che cosa leggono le famiglie (ritrovo, orari, costo)
              <textarea
                name="body"
                required
                minLength={10}
                maxLength={20000}
                defaultValue={`${t.title}, ${t.destination}, ${formatDate(t.startsOn)}. Ritrovo e orari: `}
              />
            </label>
            <DateField
              label="Rispondono entro"
              name="deadline"
              required
              min={todayIso()}
              max={t.startsOn}
              defaultValue={
                addDays(t.startsOn, -3) < todayIso() ? todayIso() : addDays(t.startsOn, -3)
              }
            />
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Invia la richiesta
            </button>
          </form>
        </Dialog>
      ) : null}
      {dialog === 'companion' ? (
        <Dialog title="Aggiungi un accompagnatore" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              void act(`/field-trips/${id}/companions`, 'Accompagnatore aggiunto', {
                teacherId: String(new FormData(e.currentTarget).get('teacherId')),
              });
            }}
          >
            <SelectField
              label="Docente"
              name="teacherId"
              required
              options={teachers.map((m) => [m.userId, m.displayName] as const)}
            />
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Aggiungi
            </button>
          </form>
        </Dialog>
      ) : null}
      {dialog === 'cancel' ? (
        <CancelDialog
          title="Annulla l’uscita"
          hint="Le famiglie e gli accompagnatori lo vedono; l’uscita resta nello storico."
          confirm="Annulla l’uscita"
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await act(`/field-trips/${id}/cancel`, 'Uscita annullata', { reason });
          }}
        />
      ) : null}
      {signing ? (
        <Dialog title={`Foglio firmato da ${signing.displayName}`} onClose={() => setSigning(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const signedOn = String(new FormData(e.currentTarget).get('signedOn'));
              void act(
                `/trip-companions/${signing.id}/paper-commitment`,
                'Foglio registrato: obbligo di vigilanza assunto',
                { signedOn },
              ).then((ok) => {
                if (ok) setSigning(null);
              });
            }}
          >
            <p className="label">
              L’accompagnatore ha firmato il foglio con cui assume l’obbligo di vigilanza.
            </p>
            <DateField
              label="Data scritta sul foglio"
              name="signedOn"
              required
              defaultValue={todayIso()}
              max={todayIso()}
            />
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra il foglio
            </button>
          </form>
        </Dialog>
      ) : null}
      {removing ? (
        <CancelDialog
          title={removing.title}
          confirm={removing.confirm}
          onClose={() => setRemoving(null)}
          onConfirm={async (reason) => {
            await act(removing.path, removing.done, { reason });
          }}
        />
      ) : null}
    </Block>
  );
}
