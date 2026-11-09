'use client';

import { PaymentNoticeSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { NoticeDialog, ReceiptDialog } from '@/components/payment-documents';
import { useSession } from '@/components/session';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { euro, formatDate, formatInstant, PAYMENT_STATUS_LABELS, PAYMENT_TONE } from '@/lib/format';

/** The family's pagoPA notices: what to pay, by when, with the code for the payment app. */
export default function FamilyPaymentsPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const [showing, setShowing] = useState<{ id: string; kind: 'notice' | 'receipt' } | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/students/${sid}/payment-notices`, { schema: z.array(PaymentNoticeSchema) }),
    [call, sid],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const open = data.filter((n) => n.status === 'to_pay' || n.status === 'expired');
  const rest = data.filter((n) => !open.includes(n));
  return (
    <>
      <h1 className="title">Pagamenti</h1>
      <p className="subtitle">
        Paga con l’app IO, la banca o un punto pagoPA: apri l’avviso per il codice QR, o scaricalo
        in PDF e stampalo.
      </p>
      {data.length === 0 ? (
        <Empty title="Nessun avviso di pagamento.">Gli avvisi della scuola compaiono qui.</Empty>
      ) : null}
      {open.length > 0 ? (
        <section className="block" aria-labelledby="da-pagare">
          <div className="block-head">
            <h2 id="da-pagare">Da pagare</h2>
          </div>
          <ul className="plain todo-list">
            {open.map((n) => (
              <li key={n.id} className="todo">
                <div className="what">
                  {n.description}
                  <small>
                    Entro il {formatDate(n.dueOn)}. Codice avviso{' '}
                    <span className="num">{n.noticeCode}</span>
                  </small>
                </div>
                <strong className="num">{euro(n.amountCents)}</strong>
                <span className={`tag ${PAYMENT_TONE[n.status] ?? ''}`}>
                  {PAYMENT_STATUS_LABELS[n.status] ?? n.status}
                </span>
                <button
                  type="button"
                  className="btn small line"
                  aria-label={`Apri l’avviso «${n.description}»`}
                  onClick={() => setShowing({ id: n.id, kind: 'notice' })}
                >
                  Avviso
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {rest.length > 0 ? (
        <section className="block" aria-labelledby="storico">
          <div className="block-head">
            <h2 id="storico">Pagati, rimborsati e annullati</h2>
          </div>
          <ul className="plain todo-list">
            {rest.map((n) => (
              <li key={n.id} className="todo">
                <div className="what">
                  {n.description}
                  <small>
                    {n.paidAt
                      ? `Pagato il ${formatInstant(n.paidAt)}`
                      : n.cancellation
                        ? `Annullato: ${n.cancellation.reason}`
                        : ''}
                  </small>
                  {n.refund ? (
                    <small>
                      Rimborsati {euro(n.refund.amountCents)} con bonifico il{' '}
                      {formatDate(n.refund.refundedOn)}: {n.refund.reason}
                    </small>
                  ) : null}
                </div>
                <strong className="num">{euro(n.amountCents)}</strong>
                <span className={`tag ${PAYMENT_TONE[n.status] ?? ''}`}>
                  {PAYMENT_STATUS_LABELS[n.status] ?? n.status}
                </span>
                {n.paidAt ? (
                  <button
                    type="button"
                    className="btn small line"
                    aria-label={`Ricevuta di «${n.description}»`}
                    onClick={() => setShowing({ id: n.id, kind: 'receipt' })}
                  >
                    Ricevuta
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {showing?.kind === 'notice' ? (
        <NoticeDialog noticeId={showing.id} onClose={() => setShowing(null)} />
      ) : null}
      {showing?.kind === 'receipt' ? (
        <ReceiptDialog noticeId={showing.id} onClose={() => setShowing(null)} />
      ) : null}
    </>
  );
}
