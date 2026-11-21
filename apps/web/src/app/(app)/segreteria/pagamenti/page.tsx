'use client';

import {
  ClassPaymentsSchema,
  CreatedPaymentNoticesSchema,
  EnrollmentSchema,
  FieldTripSchema,
  FieldTripSummarySchema,
  PAYMENT_PURPOSES,
  type PaymentNotice,
  RefundSettingsSchema,
} from '@registro/contracts';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { EuroField, euroError } from '@/components/euro-field';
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
  parseEuro,
  todayIso,
} from '@/lib/format';
import { CreditorSettingsBlock } from './creditor-settings-block';

/**
 * pagoPA notices: one position per student, for a student, a class or the participants of a
 * trip; the state of each class at a glance; the refund of a paid notice, by bank transfer
 * (PAG-6). The payment partner is still a fake driver (PAG-2).
 */
export default function PaymentsPage() {
  const { call, myClasses, can } = useSession();
  const toast = useToast();
  const [classId, setClassId] = useState(myClasses[0]?.id ?? '');
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<PaymentNotice | null>(null);
  const [showing, setShowing] = useState<{ id: string; kind: 'notice' | 'receipt' } | null>(null);
  const [refunding, setRefunding] = useState<PaymentNotice | null>(null);
  const [filter, setFilter] = useState<'all' | 'to_pay' | 'paid' | 'expired' | 'refunded'>('all');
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
            {s.counts.refunded > 0 ? (
              <Stat label="Rimborsato" value={euro(s.refundedCents)} />
            ) : null}
          </div>
          <div style={{ maxWidth: 420, marginTop: 10 }}>
            <Meter ratio={due ? s.paidCents / due : 0} />
          </div>
          <Block
            title="Avvisi della classe"
            hint={`${notices.length} di ${data.notices.length} avvisi`}
            liveHint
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
                  ['refunded', 'Rimborsati'],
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
                          {n.refund ? (
                            <div className="label">
                              {euro(n.refund.amountCents)} rimborsati il{' '}
                              {formatDate(n.refund.refundedOn)}: {n.refund.reason}
                              {n.refund.reference ? ` (bonifico ${n.refund.reference})` : ''}
                            </div>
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
                          ) : n.status === 'paid' ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Registra il rimborso a ${n.studentName}`}
                              onClick={() => setRefunding(n)}
                            >
                              Rimborso
                            </button>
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
      {refunding ? (
        <RefundDialog
          notice={refunding}
          onClose={() => setRefunding(null)}
          onDone={() => {
            setRefunding(null);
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

/**
 * The refund of a paid notice: the money goes back by bank transfer, outside pagoPA. Once, with
 * a reason; part of the amount and the transfer reference as the school's regulation says.
 */
function RefundDialog({
  notice,
  onClose,
  onDone,
}: {
  notice: PaymentNotice;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [amountError, setAmountError] = useState<string | null>(null);
  const { data: policy } = useLoad(
    () => call('/school/refund-settings', { schema: RefundSettingsSchema }),
    [call],
  );
  const today = todayIso();
  return (
    <Dialog title={`Rimborso a ${notice.studentName}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const amount = String(f.get('amount') ?? '').trim();
          const reference = String(f.get('reference') ?? '').trim();
          const problem = euroError(amount);
          setAmountError(problem);
          if (problem) {
            e.currentTarget.querySelector<HTMLInputElement>('input[name="amount"]')?.focus();
            return;
          }
          setBusy(true);
          const ok = await toast.run(
            () =>
              call(`/payment-notices/${notice.id}/refund`, {
                method: 'POST',
                body: {
                  reason: String(f.get('reason') ?? '').trim(),
                  refundedOn: String(f.get('refundedOn')),
                  ...(amount ? { amountCents: parseEuro(amount) } : {}),
                  ...(reference ? { reference } : {}),
                },
              }),
            'Rimborso registrato',
          );
          setBusy(false);
          if (ok) onDone();
        }}
      >
        <p className="label">
          {notice.description}: pagati {euro(notice.amountCents)}
          {notice.paidAt ? ` il ${formatInstant(notice.paidAt)}` : ''}. Il rimborso si fa con un
          bonifico, fuori da pagoPA; l’avviso resta pagato nello storico, con il rimborso accanto.
          Non si corregge.
        </p>
        <label className="field">
          Motivo
          <input name="reason" required minLength={3} maxLength={500} />
        </label>
        <div className="form-row">
          <DateField label="Giorno del bonifico" name="refundedOn" required max={today} />
          {policy?.partialAllowed ? (
            <EuroField
              label="Importo in euro (vuoto = tutto)"
              name="amount"
              error={amountError}
              onInput={() => setAmountError(null)}
            />
          ) : null}
        </div>
        <label className="field">
          Riferimento del bonifico (CRO o TRN)
          {policy?.transferReferenceRequired ? '' : ', se c’è'}
          <input
            name="reference"
            maxLength={80}
            required={policy?.transferReferenceRequired ?? false}
          />
        </label>
        <div className="actions">
          <button type="submit" className="btn accent" disabled={busy}>
            Registra il rimborso
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Lascia com’è
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** A notice as it will be sent, shown before it is sent (WCAG 3.3.4: checked and confirmed). */
interface NoticeDraft {
  body: Record<string, unknown>;
  /** «24 avvisi da 15,00 €, scadenza 30/11/2026». */
  summary: string;
  /** For whom, in words. */
  who: string;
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
  const [amountError, setAmountError] = useState<string | null>(null);
  const [draft, setDraft] = useState<NoticeDraft | null>(null);
  const [busy, setBusy] = useState(false);
  // A second click while the first is still running never sends the notices again.
  const sending = useRef(false);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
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
  useEffect(() => {
    if (draft) summaryRef.current?.focus();
  }, [draft]);

  /** First step: check the amount and say what is about to be created. */
  async function review(form: HTMLFormElement) {
    const f = new FormData(form);
    const amountText = String(f.get('amount') ?? '');
    const problem = euroError(amountText, { required: true });
    setAmountError(problem);
    if (problem) {
      form.querySelector<HTMLInputElement>('input[name="amount"]')?.focus();
      return;
    }
    const amountCents = parseEuro(amountText) ?? 0;
    const tripId = String(f.get('fieldTripId') ?? '');
    const dueOn = String(f.get('dueOn'));
    let count = 0;
    let who = '';
    if (kind === 'class') {
      count = data?.enrollments.length ?? 0;
      who = `gli studenti della ${className(classId)}`;
    } else if (kind === 'student') {
      const studentId = String(f.get('studentId'));
      const student = data?.enrollments.find((x) => x.studentId === studentId)?.student;
      count = 1;
      who = student ? fullName(student) : 'lo studente scelto';
    } else {
      const trip = await call(`/field-trips/${tripId}`, { schema: FieldTripSchema }).catch(
        () => null,
      );
      count = trip?.participants.length ?? 0;
      who = trip ? `i partecipanti di «${trip.title}»` : 'i partecipanti dell’uscita';
    }
    setDraft({
      body: {
        recipients:
          kind === 'class'
            ? { kind, classGroupId: classId }
            : kind === 'student'
              ? { kind, studentId: String(f.get('studentId')) }
              : { kind },
        purpose: kind === 'trip_participants' ? 'trip' : String(f.get('purpose')),
        description: String(f.get('description')).trim(),
        amountCents,
        dueOn,
        ...(tripId ? { fieldTripId: tripId } : {}),
      },
      summary: `${count === 1 ? 'Un avviso' : `${count} avvisi`} da ${euro(amountCents)}, scadenza ${formatDate(dueOn)}`,
      who,
    });
  }

  /** Second step: create them, once; the button stays disabled while the API works. */
  async function create() {
    if (!draft || sending.current) return;
    sending.current = true;
    setBusy(true);
    let count = 0;
    const ok = await toast.run(async () => {
      count = (
        await call('/payment-notices', {
          method: 'POST',
          schema: CreatedPaymentNoticesSchema,
          body: draft.body,
        })
      ).ids.length;
    }, 'Avvisi creati');
    sending.current = false;
    setBusy(false);
    if (ok) {
      toast.ok(count === 1 ? 'Avviso creato' : `${count} avvisi creati`);
      onDone();
    }
  }

  return (
    <Dialog title={`Nuovo avviso, ${className(classId)}`} onClose={onClose}>
      {draft ? (
        <div className="form">
          <p ref={summaryRef} tabIndex={-1}>
            <strong>{draft.summary}</strong>, per {draft.who}.
          </p>
          <p className="label">
            Causale: {String(draft.body.description)}. Gli avvisi vanno a pagoPA e le famiglie li
            vedono subito: un avviso sbagliato si annulla, uno per uno, con un motivo.
          </p>
          <div className="actions">
            {/* `aria-disabled`, not `disabled`: while the notices go out the button keeps the
                focus instead of dropping it to the page, and `sending` ignores a second press. */}
            <button
              type="button"
              className="btn accent"
              aria-disabled={busy || undefined}
              onClick={() => void create()}
            >
              {busy ? 'Creo gli avvisi…' : 'Conferma'}
            </button>
            <button
              type="button"
              className="btn ghost"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (sending.current) return;
                setDraft(null);
                setTimeout(
                  () =>
                    formRef.current
                      ?.querySelector<HTMLButtonElement>('button[type="submit"]')
                      ?.focus(),
                  0,
                );
              }}
            >
              Modifica
            </button>
          </div>
        </div>
      ) : null}
      <form
        ref={formRef}
        className="form"
        style={draft ? { display: 'none' } : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          void review(e.currentTarget);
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
          <EuroField
            label="Importo in euro"
            name="amount"
            required
            error={amountError}
            onInput={() => setAmountError(null)}
          />
          <DateField label="Scadenza" name="dueOn" required min={today} />
        </div>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Crea gli avvisi
        </button>
      </form>
    </Dialog>
  );
}
