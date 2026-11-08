'use client';

import {
  StudentSchema,
  TEXTBOOK_AID_KINDS,
  TEXTBOOK_COPY_CONDITIONS,
  type TextbookAid,
  TextbookAidSchema,
  type TextbookCopy,
  TextbookCopySchema,
  type TextbookLoan,
  type TextbookLoanRequest,
  TextbookLoanRequestSchema,
  TextbookLoanSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { RequestForm } from '@/components/textbook-loan-request';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import {
  euro,
  formatDate,
  TEXTBOOK_AID_KIND_LABELS,
  TEXTBOOK_COPY_CONDITION_LABELS,
  TEXTBOOK_LOAN_REQUEST_STATUS_LABELS,
  TEXTBOOK_NOT_ADMITTED_LABELS,
  todayIso,
} from '@/lib/format';
import { LoanSettingsBlock } from './loan-settings-block';

const CONDITIONS = TEXTBOOK_COPY_CONDITIONS.map(
  (c) => [c, TEXTBOOK_COPY_CONDITION_LABELS[c] ?? c] as const,
);

/** Euro written by a person («12,50») in cents; `null` if it is not a number. */
const cents = (value: string) => {
  const n = Number(value.trim().replace(/\./g, '').replace(',', '.'));
  return value.trim() === '' || Number.isNaN(n) ? null : Math.round(n * 100);
};

type Cancelling = { title: string; path: string; done: string; confirm: string };

/**
 * Libri in comodato: the copies the school lends, the requests of the families ranked by the
 * school's criteria, deliveries and returns with the state of the copy, the contributions and
 * book vouchers received for each student. For the office; the criteria for the presidenza.
 */
export default function TextbookLoansPage() {
  const { call } = useSession();
  const toast = useToast();
  const { year, years } = useCurrentYear();
  const [yearId, setYearId] = useState<string | null>(null);
  const current = years.find((y) => y.id === (yearId ?? year?.id)) ?? null;
  const [dialog, setDialog] = useState<
    | { kind: 'copy' }
    | { kind: 'deliver'; request?: TextbookLoanRequest }
    | { kind: 'return'; loan: TextbookLoan }
    | { kind: 'decide'; request: TextbookLoanRequest }
    | { kind: 'aid' }
    | { kind: 'request' }
    | null
  >(null);
  const [cancelling, setCancelling] = useState<Cancelling | null>(null);
  const { data, error, reload } = useLoad(async () => {
    if (!current) return null;
    const [requests, copies, loans, aids, students] = await Promise.all([
      call(`/textbook-loan-requests?schoolYearId=${current.id}`, {
        schema: z.array(TextbookLoanRequestSchema),
      }),
      call('/textbook-copies', { schema: z.array(TextbookCopySchema) }),
      call(`/textbook-loans?schoolYearId=${current.id}`, { schema: z.array(TextbookLoanSchema) }),
      call(`/textbook-aids?schoolYearId=${current.id}`, { schema: z.array(TextbookAidSchema) }),
      call('/students', { schema: z.array(StudentSchema) }),
    ]);
    return { requests, copies, loans, aids, students };
  }, [call, current?.id]);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const done = () => {
    setDialog(null);
    void reload();
  };
  const requests = data.requests.filter((r) => !r.cancellation);
  const loans = data.loans.filter((l) => !l.cancellation);
  const out = loans.filter((l) => !l.returnedOn);
  const overdue = out.filter((l) => l.overdue).length;
  const stock = data.copies.filter((c) => !c.cancellation);
  const aids = data.aids.filter((a) => !a.cancellation);

  return (
    <>
      <PageHead
        title="Libri in comodato"
        subtitle="Copie della scuola, domande delle famiglie, consegne, restituzioni e contributi"
        aside={
          <div className="actions">
            <div className="stats">
              <Stat label="Domande" value={requests.length} />
              <Stat label="In prestito" value={out.length} />
              <Stat label="In ritardo" value={overdue} tone={overdue ? 'red' : undefined} />
            </div>
            <SelectField
              className="compact inline-label"
              label="Anno"
              value={current?.id ?? ''}
              onChange={setYearId}
              options={years.map((y) => [y.id, y.label] as const)}
            />
          </div>
        }
      />

      <Block
        title="Graduatoria delle domande"
        hint="Nell’ordine dei criteri della scuola"
        action={
          <button
            type="button"
            className="btn small"
            disabled={!current}
            onClick={() => setDialog({ kind: 'request' })}
          >
            Registra una domanda
          </button>
        }
      >
        {requests.length === 0 ? (
          <Empty title="Nessuna domanda per quest’anno.">
            Le famiglie la presentano dalla loro area «Libri in comodato»; una domanda su carta la
            registri con «Registra una domanda».
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col" className="r">
                    Posto
                  </th>
                  <th scope="col">Studente</th>
                  <th scope="col" className="r">
                    ISEE
                  </th>
                  <th scope="col" className="r">
                    Figli a carico
                  </th>
                  <th scope="col">Presentata</th>
                  <th scope="col">Stato</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const [label, tone] = TEXTBOOK_LOAN_REQUEST_STATUS_LABELS[r.status] ?? [
                    r.status,
                    '',
                  ];
                  return (
                    <tr key={r.id}>
                      <td className="r num">{r.position ?? '–'}</td>
                      <th scope="row">
                        {r.studentName}
                        {r.level ? <div className="label">{r.level}ª classe</div> : null}
                        {!r.admitted && r.notAdmittedReason ? (
                          <div className="label">
                            Fuori graduatoria:{' '}
                            {TEXTBOOK_NOT_ADMITTED_LABELS[r.notAdmittedReason] ??
                              r.notAdmittedReason}
                          </div>
                        ) : null}
                      </th>
                      <td className="r num">{r.iseeCents !== null ? euro(r.iseeCents) : '–'}</td>
                      <td className="r num">{r.dependentChildren ?? '–'}</td>
                      <td>{formatDate(r.submittedAt.slice(0, 10))}</td>
                      <td>
                        <span className={`tag ${tone}`}>{label}</span>
                        {r.decisionNote ? <div className="label">{r.decisionNote}</div> : null}
                      </td>
                      <td className="r" style={{ whiteSpace: 'nowrap' }}>
                        {r.status === 'submitted' ? (
                          <button
                            type="button"
                            className="btn small line"
                            aria-label={`Decidi la domanda di ${r.studentName}`}
                            onClick={() => setDialog({ kind: 'decide', request: r })}
                          >
                            Decidi
                          </button>
                        ) : null}
                        {r.status === 'granted' ? (
                          <button
                            type="button"
                            className="btn small line"
                            aria-label={`Consegna un libro a ${r.studentName}`}
                            onClick={() => setDialog({ kind: 'deliver', request: r })}
                          >
                            Consegna
                          </button>
                        ) : null}
                        {r.status === 'submitted' ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Ritira la domanda di ${r.studentName}`}
                            onClick={() =>
                              setCancelling({
                                title: `Ritira la domanda di ${r.studentName}`,
                                path: `/textbook-loan-requests/${r.id}/withdraw`,
                                done: 'Domanda ritirata',
                                confirm: 'Ritira la domanda',
                              })
                            }
                          >
                            Ritira
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>

      <Block
        title="Prestiti"
        hint={`${out.length} fuori, ${loans.length - out.length} restituiti`}
        action={
          <button
            type="button"
            className="btn small"
            disabled={!current || stock.length === 0}
            onClick={() => setDialog({ kind: 'deliver' })}
          >
            Consegna un libro
          </button>
        }
      >
        {loans.length === 0 ? (
          <Empty title="Nessun libro consegnato quest’anno.">
            Registra le copie della scuola, poi consegnale con «Consegna un libro».
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Libro</th>
                  <th scope="col">Studente</th>
                  <th scope="col">Consegnato</th>
                  <th scope="col">Da rendere entro</th>
                  <th scope="col">Restituito</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.id}>
                    <th scope="row">
                      {l.title}
                      <div className="label">
                        Inventario {l.inventoryNumber}, ISBN {l.isbn}
                      </div>
                    </th>
                    <td>{l.studentName}</td>
                    <td>
                      {formatDate(l.deliveredOn)}
                      <div className="label">{TEXTBOOK_COPY_CONDITION_LABELS[l.conditionOut]}</div>
                    </td>
                    <td>
                      {formatDate(l.dueOn)}
                      {l.overdue ? <span className="tag red">In ritardo</span> : null}
                    </td>
                    <td>
                      {l.returnedOn ? (
                        <>
                          {formatDate(l.returnedOn)}
                          <div className="label">
                            {l.conditionIn ? TEXTBOOK_COPY_CONDITION_LABELS[l.conditionIn] : ''}
                            {l.returnNotes ? `: ${l.returnNotes}` : ''}
                          </div>
                        </>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td className="r" style={{ whiteSpace: 'nowrap' }}>
                      {!l.returnedOn ? (
                        <>
                          <button
                            type="button"
                            className="btn small line"
                            aria-label={`Restituzione: ${l.title}, ${l.studentName}`}
                            onClick={() => setDialog({ kind: 'return', loan: l })}
                          >
                            Restituito
                          </button>
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Annulla la consegna: ${l.title}, ${l.studentName}`}
                            onClick={() =>
                              setCancelling({
                                title: `Annulla la consegna di «${l.title}» a ${l.studentName}`,
                                path: `/textbook-loans/${l.id}/cancel`,
                                done: 'Consegna annullata',
                                confirm: 'Annulla la consegna',
                              })
                            }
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

      <Block
        title="Copie della scuola"
        hint={`${stock.length} in inventario`}
        action={
          <button type="button" className="btn small" onClick={() => setDialog({ kind: 'copy' })}>
            Registra una copia
          </button>
        }
      >
        {data.copies.length === 0 ? (
          <Empty title="Nessuna copia registrata.">
            Registra ogni copia con il suo numero di inventario e lo stato in cui si trova.
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Inventario</th>
                  <th scope="col">Libro</th>
                  <th scope="col">Stato</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.copies.map((c: TextbookCopy) => (
                  <tr key={c.id}>
                    <th scope="row" className="num">
                      {c.inventoryNumber}
                    </th>
                    <td>
                      {c.title}
                      <div className="label">ISBN {c.isbn}</div>
                    </td>
                    <td>
                      {c.cancellation ? (
                        <span className="tag ink">Fuori inventario: {c.cancellation.reason}</span>
                      ) : (
                        <>
                          {TEXTBOOK_COPY_CONDITION_LABELS[c.condition] ?? c.condition}
                          {c.loanId ? <span className="tag amber">In prestito</span> : null}
                        </>
                      )}
                    </td>
                    <td className="r">
                      {!c.cancellation && !c.loanId ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Togli dall’inventario: ${c.inventoryNumber}`}
                          onClick={() =>
                            setCancelling({
                              title: `Togli dall’inventario la copia ${c.inventoryNumber}`,
                              path: `/textbook-copies/${c.id}/retire`,
                              done: 'Copia tolta dall’inventario',
                              confirm: 'Togli dall’inventario',
                            })
                          }
                        >
                          Togli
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

      <Block
        title="Contributi e buoni libri"
        hint={`Ricevuti quest’anno: ${euro(aids.reduce((n, a) => n + a.amountCents, 0))}`}
        action={
          <button
            type="button"
            className="btn small"
            disabled={!current}
            onClick={() => setDialog({ kind: 'aid' })}
          >
            Registra un contributo
          </button>
        }
      >
        {aids.length === 0 ? (
          <Empty title="Nessun contributo registrato.">
            Registra i buoni libri e i contributi ricevuti per ogni studente.
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {aids.map((a: TextbookAid) => (
              <li key={a.id} className="todo">
                <div className="what">
                  {a.studentName}: {TEXTBOOK_AID_KIND_LABELS[a.kind] ?? a.kind}
                  <small>
                    {a.source}, ricevuto il {formatDate(a.receivedOn)}
                    {a.reference ? `, ${a.reference}` : ''}
                  </small>
                </div>
                <strong className="num">{euro(a.amountCents)}</strong>
                <button
                  type="button"
                  className="btn small ghost"
                  aria-label={`Annulla il contributo di ${a.studentName}`}
                  onClick={() =>
                    setCancelling({
                      title: `Annulla il contributo di ${a.studentName}`,
                      path: `/textbook-aids/${a.id}/cancel`,
                      done: 'Contributo annullato',
                      confirm: 'Annulla il contributo',
                    })
                  }
                >
                  Annulla
                </button>
              </li>
            ))}
          </ul>
        )}
      </Block>

      <LoanSettingsBlock onChanged={() => void reload()} />

      {dialog?.kind === 'copy' ? (
        <Dialog title="Registra una copia" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const s = (k: string) => String(f.get(k) ?? '').trim();
              if (
                await toast.run(
                  () =>
                    call('/textbook-copies', {
                      method: 'POST',
                      body: {
                        isbn: s('isbn'),
                        title: s('title'),
                        inventoryNumber: s('inventoryNumber'),
                        condition: s('condition'),
                        ...(s('notes') ? { notes: s('notes') } : {}),
                      },
                    }),
                  'Copia registrata',
                )
              )
                done();
            }}
          >
            <div className="form-row">
              <label className="field">
                Numero di inventario
                <input name="inventoryNumber" required maxLength={40} />
              </label>
              <label className="field">
                ISBN
                <input name="isbn" required minLength={10} maxLength={17} inputMode="numeric" />
              </label>
            </div>
            <label className="field">
              Titolo
              <input name="title" required minLength={2} maxLength={300} />
            </label>
            <SelectField label="Stato" name="condition" defaultValue="good" options={CONDITIONS} />
            <label className="field">
              Note
              <input name="notes" maxLength={500} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra
            </button>
          </form>
        </Dialog>
      ) : null}

      {dialog?.kind === 'deliver' && current ? (
        <Dialog title="Consegna un libro" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const studentId = String(f.get('studentId') ?? '');
              const request = requests.find(
                (r) => r.studentId === studentId && r.status === 'granted',
              );
              if (
                await toast.run(
                  () =>
                    call('/textbook-loans', {
                      method: 'POST',
                      body: {
                        copyId: String(f.get('copyId') ?? ''),
                        studentId,
                        schoolYearId: current.id,
                        deliveredOn: String(f.get('deliveredOn') ?? ''),
                        ...(request ? { requestId: request.id } : {}),
                      },
                    }),
                  'Libro consegnato',
                )
              )
                done();
            }}
          >
            <SelectField
              label="Studente"
              name="studentId"
              required
              defaultValue={dialog.request?.studentId}
              options={data.students.map((s) => [s.id, `${s.familyName} ${s.givenName}`] as const)}
            />
            <SelectField
              label="Copia"
              name="copyId"
              required
              options={stock
                .filter((c) => !c.loanId && c.condition !== 'damaged' && c.condition !== 'lost')
                .map(
                  (c) =>
                    [
                      c.id,
                      `${c.inventoryNumber}: ${c.title} (${TEXTBOOK_COPY_CONDITION_LABELS[c.condition]})`,
                    ] as const,
                )}
            />
            <DateField
              label="Consegnato il"
              name="deliveredOn"
              required
              defaultValue={todayIso()}
            />
            <p className="label">
              La data di restituzione segue il giorno scelto dalla scuola nei criteri del comodato.
            </p>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Consegna
            </button>
          </form>
        </Dialog>
      ) : null}

      {dialog?.kind === 'return' ? (
        <Dialog title={`Restituzione di «${dialog.loan.title}»`} onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const notes = String(f.get('notes') ?? '').trim();
              if (
                await toast.run(
                  () =>
                    call(`/textbook-loans/${dialog.loan.id}/return`, {
                      method: 'POST',
                      body: {
                        returnedOn: String(f.get('returnedOn') ?? ''),
                        condition: String(f.get('condition') ?? ''),
                        ...(notes ? { notes } : {}),
                      },
                    }),
                  'Restituzione registrata',
                )
              )
                done();
            }}
          >
            <p>
              {dialog.loan.studentName}, copia {dialog.loan.inventoryNumber}, consegnata il{' '}
              {formatDate(dialog.loan.deliveredOn)} in stato «
              {TEXTBOOK_COPY_CONDITION_LABELS[dialog.loan.conditionOut]}».
            </p>
            <div className="form-row">
              <DateField
                label="Restituito il"
                name="returnedOn"
                required
                defaultValue={todayIso()}
              />
              <SelectField
                label="Stato al rientro"
                name="condition"
                defaultValue={dialog.loan.conditionOut}
                options={CONDITIONS}
              />
            </div>
            <label className="field">
              Note sullo stato
              <input name="notes" maxLength={500} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra
            </button>
          </form>
        </Dialog>
      ) : null}

      {dialog?.kind === 'decide' ? (
        <Dialog title={`Domanda di ${dialog.request.studentName}`} onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const note = String(f.get('note') ?? '').trim();
              if (
                await toast.run(
                  () =>
                    call(`/textbook-loan-requests/${dialog.request.id}/decide`, {
                      method: 'POST',
                      body: { status: String(f.get('status') ?? ''), ...(note ? { note } : {}) },
                    }),
                  'Decisione registrata',
                )
              )
                done();
            }}
          >
            <SelectField
              label="Decisione"
              name="status"
              defaultValue="granted"
              options={[
                ['granted', 'Accolta'],
                ['refused', 'Non accolta'],
              ]}
            />
            <label className="field">
              Nota per la famiglia (obbligatoria se non accolta)
              <input name="note" maxLength={500} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra
            </button>
          </form>
        </Dialog>
      ) : null}

      {dialog?.kind === 'aid' && current ? (
        <Dialog title="Registra un contributo" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const s = (k: string) => String(f.get(k) ?? '').trim();
              const amountCents = cents(s('amount'));
              if (amountCents === null) {
                toast.error(new Error('Scrivi l’importo in euro, per esempio 150 o 150,50.'));
                return;
              }
              if (
                await toast.run(
                  () =>
                    call('/textbook-aids', {
                      method: 'POST',
                      body: {
                        studentId: s('studentId'),
                        schoolYearId: current.id,
                        kind: s('kind'),
                        amountCents,
                        source: s('source'),
                        receivedOn: s('receivedOn'),
                        ...(s('reference') ? { reference: s('reference') } : {}),
                      },
                    }),
                  'Contributo registrato',
                )
              )
                done();
            }}
          >
            <SelectField
              label="Studente"
              name="studentId"
              required
              options={data.students.map((s) => [s.id, `${s.familyName} ${s.givenName}`] as const)}
            />
            <div className="form-row">
              <SelectField
                label="Tipo"
                name="kind"
                defaultValue="voucher"
                options={TEXTBOOK_AID_KINDS.map(
                  (k) => [k, TEXTBOOK_AID_KIND_LABELS[k] ?? k] as const,
                )}
              />
              <label className="field">
                Importo in euro
                <input name="amount" required inputMode="decimal" />
              </label>
              <DateField label="Ricevuto il" name="receivedOn" required defaultValue={todayIso()} />
            </div>
            <label className="field">
              Chi lo eroga
              <input
                name="source"
                required
                minLength={2}
                maxLength={200}
                placeholder="Comune, buono libri 2026/27"
              />
            </label>
            <label className="field">
              Riferimento (facoltativo)
              <input name="reference" maxLength={200} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra
            </button>
          </form>
        </Dialog>
      ) : null}

      {dialog?.kind === 'request' && current ? (
        <Dialog title="Registra una domanda su carta" onClose={() => setDialog(null)}>
          <RequestForm
            schoolYearId={current.id}
            students={data.students.map((s) => [s.id, `${s.familyName} ${s.givenName}`] as const)}
            onDone={done}
          />
        </Dialog>
      ) : null}

      {cancelling ? (
        <CancelDialog
          title={cancelling.title}
          confirm={cancelling.confirm}
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(cancelling.path, { method: 'POST', body: { reason } }),
                cancelling.done,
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
