'use client';

import {
  ClassPaymentsSchema,
  CreatedPaymentNoticesSchema,
  EnrollmentSchema,
  FieldTripSummarySchema,
  PAYMENT_PURPOSES,
  type PaymentNotice,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { NoticeDialog, ReceiptDialog } from '@/components/payment-documents';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  Meter,
  PageHead,
  Scroll,
  Segmented,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  byName,
  euro,
  formatDate,
  formatInstant,
  fullName,
  PAYMENT_PURPOSE_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_TONE,
  todayIso,
} from '@/lib/format';
import { CreditorSettingsBlock } from './creditor-settings-block';

/**
 * pagoPA notices: one position per student, for a student, a class or the participants of a
 * trip; the state of each class at a glance. The payment partner is still a fake driver (PAG-2).
 */
export default function PaymentsPage() {
  const { call, myClasses, can } = useSession();
  const toast = useToast();
  const [classId, setClassId] = useState(myClasses[0]?.id ?? '');
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<PaymentNotice | null>(null);
  const [showing, setShowing] = useState<{ id: string; kind: 'notice' | 'receipt' } | null>(null);
  const [filter, setFilter] = useState<'all' | 'to_pay' | 'paid' | 'expired'>('all');
  const manages = can.has('payments.manage');
  const { data, error, reload } = useLoad(
    () =>
      classId
        ? call(`/classes/${classId}/payment-notices`, { schema: ClassPaymentsSchema })
        : Promise.resolve(null),
    [call, classId],
  );

  async function act(path: string, done: string, body: unknown = {}) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) void reload();
  }

  if (!manages)
    return (
      <>
        <PageHead title="Pagamenti" />
        <Empty title="Non segui i pagamenti.">
          Gli avvisi pagoPA li emettono il DSGA, la segreteria e il dirigente.
        </Empty>
      </>
    );
  if (error) return <ErrorNote error={error} retry={reload} />;
  const notices = (data?.notices ?? [])
    .filter((n) => filter === 'all' || n.status === filter)
    .sort(
      (a, b) => a.studentName.localeCompare(b.studentName, 'it') || a.dueOn.localeCompare(b.dueOn),
    );
  const s = data?.summary;
  const due = s ? s.outstandingCents + s.paidCents : 0;

  return (
    <>
      <PageHead
        title="Pagamenti pagoPA"
        subtitle="Avvisi per studente, per classe o per i partecipanti di un’uscita, con lo stato per classe"
        aside={
          <div className="actions">
            <SelectField
              label="Classe"
              className="compact inline-label"
              value={classId}
              onChange={setClassId}
              options={myClasses.map((c) => [c.id, c.name] as const)}
            />
            <button
              type="button"
              className="btn"
              disabled={!classId}
              onClick={() => setCreating(true)}
            >
              Nuovo avviso
            </button>
          </div>
        }
      />
      {!classId ? (
        <Empty title="Nessuna classe.">Crea le classi in «Classi e cattedre».</Empty>
      ) : !data || !s ? (
        <Loading />
      ) : (
        <>
          <div className="stats" style={{ marginTop: 20 }}>
            <Stat
              label="Da pagare"
              value={s.counts.to_pay}
              tone={s.counts.to_pay ? 'amber' : undefined}
            />
            <Stat label="Pagati" value={s.counts.paid} tone={s.counts.paid ? 'green' : undefined} />
            <Stat
              label="Scaduti"
              value={s.counts.expired}
              tone={s.counts.expired ? 'red' : undefined}
            />
            <Stat label="Incassato" value={euro(s.paidCents)} of={euro(due)} />
            <Stat label="Da incassare" value={euro(s.outstandingCents)} />
          </div>
          <div style={{ maxWidth: 420, marginTop: 10 }}>
            <Meter ratio={due ? s.paidCents / due : 0} />
          </div>
          <Block
            title="Avvisi della classe"
            hint={`${notices.length} di ${data.notices.length}`}
            action={
              <Segmented
                label="Quali avvisi"
                value={filter}
                onChange={setFilter}
                options={[
                  ['all', 'Tutti'],
                  ['to_pay', 'Da pagare'],
                  ['paid', 'Pagati'],
                  ['expired', 'Scaduti'],
                ]}
              />
            }
          >
            {data.notices.length === 0 ? (
              <Empty title="Nessun avviso per questa classe.">
                Crea un avviso per la classe, per uno studente o per i partecipanti di un’uscita con
                «Nuovo avviso».
              </Empty>
            ) : (
              <Scroll>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Studente</th>
                      <th scope="col">Causale</th>
                      <th scope="col" className="r">
                        Importo
                      </th>
                      <th scope="col">Scadenza</th>
                      <th scope="col">Codice avviso</th>
                      <th scope="col">Stato</th>
                      <th scope="col" className="r">
                        Azioni
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {notices.map((n) => (
                      <tr key={n.id} className={n.cancellation ? 'cancelled' : undefined}>
                        <th scope="row">{n.studentName}</th>
                        <td>
                          {n.description}
                          <div className="label">{PAYMENT_PURPOSE_LABELS[n.purpose]}</div>
                        </td>
                        <td className="r num">{euro(n.amountCents)}</td>
                        <td className="num">{formatDate(n.dueOn)}</td>
                        <td className="num" style={{ fontSize: 14 }}>
                          {n.noticeCode}
                        </td>
                        <td>
                          <span className={`tag ${PAYMENT_TONE[n.status] ?? ''}`}>
                            {PAYMENT_STATUS_LABELS[n.status] ?? n.status}
                          </span>
                          {n.paidAt ? (
                            <div className="label">il {formatInstant(n.paidAt)}</div>
                          ) : null}
                          {n.cancellation ? (
                            <div className="label">{n.cancellation.reason}</div>
                          ) : null}
                        </td>
                        <td className="r" style={{ whiteSpace: 'nowrap' }}>
                          {n.paidAt ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Ricevuta del pagamento di ${n.studentName}`}
                              onClick={() => setShowing({ id: n.id, kind: 'receipt' })}
                            >
                              Ricevuta
                            </button>
                          ) : null}
                          {n.status === 'to_pay' || n.status === 'expired' ? (
                            <>
                              <button
                                type="button"
                                className="btn small ghost"
                                aria-label={`Avviso da stampare di ${n.studentName}`}
                                onClick={() => setShowing({ id: n.id, kind: 'notice' })}
                              >
                                Avviso
                              </button>
                              <button
                                type="button"
                                className="btn small ghost"
                                aria-label={`Aggiorna lo stato dell’avviso di ${n.studentName}`}
                                onClick={() =>
                                  void act(`/payment-notices/${n.id}/refresh`, 'Stato aggiornato')
                                }
                              >
                                Aggiorna
                              </button>
                              {process.env.NODE_ENV === 'development' ? (
                                <button
                                  type="button"
                                  className="btn small ghost"
                                  aria-label={`Simula il pagamento di ${n.studentName} (prova)`}
                                  onClick={() =>
                                    void act(
                                      `/payment-notices/${n.id}/simulate-payment`,
                                      'Pagamento simulato',
                                    )
                                  }
                                >
                                  Simula
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="btn small ghost"
                                aria-label={`Annulla l’avviso di ${n.studentName}`}
                                onClick={() => setCancelling(n)}
                              >
                                Annulla
                              </button>
                            </>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            )}
          </Block>
        </>
      )}
      <CreditorSettingsBlock />
      {showing?.kind === 'notice' ? (
        <NoticeDialog noticeId={showing.id} onClose={() => setShowing(null)} />
      ) : null}
      {showing?.kind === 'receipt' ? (
        <ReceiptDialog noticeId={showing.id} onClose={() => setShowing(null)} />
      ) : null}
      {creating && classId ? (
        <NewNotice
          classId={classId}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla l’avviso di ${cancelling.studentName}`}
          hint="La posizione si chiude anche presso pagoPA; l’avviso resta nello storico come annullato."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/payment-notices/${cancelling.id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Avviso annullato',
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

function NewNotice({
  classId,
  onClose,
  onDone,
}: {
  classId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call, className } = useSession();
  const toast = useToast();
  const [kind, setKind] = useState<'class' | 'student' | 'trip_participants'>('class');
  const today = todayIso();
  const { data } = useLoad(async () => {
    const [enrollments, trips] = await Promise.all([
      call(`/classes/${classId}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
      call(`/classes/${classId}/field-trips`, { schema: z.array(FieldTripSummarySchema) }).catch(
        () => [],
      ),
    ]);
    return { enrollments, trips: trips.filter((t) => !t.cancellation) };
  }, [call, classId, today]);
  return (
    <Dialog title={`Nuovo avviso, ${className(classId)}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const amount = Number(String(f.get('amount')).replace(',', '.'));
          const tripId = String(f.get('fieldTripId') ?? '');
          let count = 0;
          const ok = await toast.run(async () => {
            count = (
              await call('/payment-notices', {
                method: 'POST',
                schema: CreatedPaymentNoticesSchema,
                body: {
                  recipients:
                    kind === 'class'
                      ? { kind, classGroupId: classId }
                      : kind === 'student'
                        ? { kind, studentId: String(f.get('studentId')) }
                        : { kind },
                  purpose: kind === 'trip_participants' ? 'trip' : String(f.get('purpose')),
                  description: String(f.get('description')).trim(),
                  amountCents: Math.round(amount * 100),
                  dueOn: String(f.get('dueOn')),
                  ...(tripId ? { fieldTripId: tripId } : {}),
                },
              })
            ).ids.length;
          }, 'Avvisi creati');
          if (ok) {
            toast.ok(count === 1 ? 'Avviso creato' : `${count} avvisi creati`);
            onDone();
          }
        }}
      >
        <Segmented
          label="Per chi"
          value={kind}
          onChange={setKind}
          options={[
            ['class', 'Tutta la classe'],
            ['student', 'Uno studente'],
            ['trip_participants', 'Partecipanti di un’uscita'],
          ]}
        />
        {kind === 'student' ? (
          <SelectField
            label="Studente"
            name="studentId"
            required
            options={[...(data?.enrollments ?? [])]
              .sort((a, b) => byName(a.student, b.student))
              .map((x) => [x.studentId, fullName(x.student)] as const)}
          />
        ) : null}
        {kind === 'trip_participants' ? (
          (data?.trips.length ?? 0) === 0 ? (
            <p className="label">Nessuna uscita per questa classe.</p>
          ) : (
            <SelectField
              label="Uscita"
              name="fieldTripId"
              required
              options={(data?.trips ?? []).map(
                (t) => [t.id, `${t.title}, ${formatDate(t.startsOn)}`] as const,
              )}
            />
          )
        ) : (
          <SelectField
            label="Motivo"
            name="purpose"
            options={PAYMENT_PURPOSES.map((p) => [p, PAYMENT_PURPOSE_LABELS[p] ?? p] as const)}
          />
        )}
        <label className="field">
          Causale (la legge la famiglia nell’app di pagamento, al massimo 140 caratteri)
          <input name="description" required minLength={3} maxLength={140} />
        </label>
        <div className="form-row">
          <label className="field">
            Importo in euro
            <input name="amount" required inputMode="decimal" />
          </label>
          <DateField label="Scadenza" name="dueOn" required min={today} />
        </div>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Crea gli avvisi
        </button>
      </form>
    </Dialog>
  );
}
