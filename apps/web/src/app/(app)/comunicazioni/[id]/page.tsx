'use client';

import { CommunicationSchema, ReadReceiptSchema, ReceiptsSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading, Meter, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ADHESION_CHOICE_LABELS,
  ADHESION_KIND_LABELS,
  formatDate,
  formatInstant,
  ordinal,
} from '@/lib/format';

/**
 * One communication: the text, the read receipt for recipients, who read it for the author. A
 * circular may be signed on the paper sheet (HYB-3): the register says so and, where the school
 * takes it only on paper, does not ask for it.
 */
export default function CommunicationPage() {
  const { id } = useParams<{ id: string }>();
  const { call, me, can, className } = useSession();
  const toast = useToast();
  const [withdrawing, setWithdrawing] = useState(false);
  const { data, error, reload } = useLoad(async () => {
    const communication = await call(`/communications/${id}`, { schema: CommunicationSchema });
    const mine = communication.authorId === me.user.id || can.office;
    const receipts = mine
      ? await call(`/communications/${id}/receipts`, { schema: ReceiptsSchema }).catch(() => null)
      : null;
    return { communication, receipts };
  }, [call, id, me.user.id, can.office]);

  async function acknowledge() {
    const ok = await toast.run(
      () =>
        call(`/communications/${id}/read`, { method: 'POST', body: {}, schema: ReadReceiptSchema }),
      'Presa visione registrata',
    );
    if (ok) void reload();
  }

  async function answer(choice: string) {
    const ok = await toast.run(
      () => call(`/communications/${id}/adhesion`, { method: 'POST', body: { choice } }),
      'Dichiarazione registrata',
    );
    if (ok) void reload();
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const c = data.communication;
  const r = data.receipts;
  const isRecipient = r ? r.recipients.some((x) => x.userId === me.user.id) : true;
  // Older servers do not say: the register asks, as before.
  const askRead = c.askRead ?? (!c.readAt && !c.cancellation && isRecipient);
  const adhesionInRegister = c.adhesion?.inRegister ?? true;
  return (
    <>
      <PageHead
        crumbs={<Link href="/comunicazioni">Comunicazioni</Link>}
        title={c.number ? `Circolare n. ${c.number}: ${c.title}` : c.title}
        subtitle={`${c.authorName}, ${formatInstant(c.publishedAt)}${c.scope === 'class' && c.classGroupId && can.staff ? `, ${className(c.classGroupId)}` : ''}`}
        aside={
          r ? (
            <div className="stats">
              <Stat label="Hanno letto" value={r.read} of={r.total} />
            </div>
          ) : null
        }
      />
      <div className="cols">
        <article className="wide" style={{ marginTop: 24 }}>
          {c.cancellation ? (
            <p className="callout red" style={{ marginBottom: 16 }}>
              Comunicazione ritirata il {formatInstant(c.cancellation.cancelledAt)}:{' '}
              {c.cancellation.reason}
            </p>
          ) : null}
          <div style={{ whiteSpace: 'pre-wrap', fontSize: 16, lineHeight: 1.65, maxWidth: '68ch' }}>
            {c.body}
          </div>
          <div className="actions" style={{ marginTop: 24 }}>
            {c.readAt ? (
              <span className="tag green">Presa visione il {formatInstant(c.readAt)}</span>
            ) : c.readOnPaperAt ? (
              <span className="tag green">
                Firmata sul foglio, registrata il {formatInstant(c.readOnPaperAt)}
              </span>
            ) : askRead && isRecipient ? (
              <button type="button" className="btn accent" onClick={() => void acknowledge()}>
                Confermo la presa visione
              </button>
            ) : null}
            {!c.cancellation && (c.authorId === me.user.id || can.office) ? (
              <button type="button" className="btn ghost" onClick={() => setWithdrawing(true)}>
                Ritira la comunicazione
              </button>
            ) : null}
          </div>
          {c.adhesion && !c.cancellation && isRecipient && !adhesionInRegister ? (
            <p className="callout" style={{ marginTop: 20 }}>
              {ADHESION_KIND_LABELS[c.adhesion.kind]}: la dichiarazione si fa sul foglio, in
              segreteria o in sala docenti
              {c.adhesion.dueOn ? `, entro il ${formatDate(c.adhesion.dueOn)}` : ''}.
            </p>
          ) : null}
          {c.adhesion && !c.cancellation && isRecipient && adhesionInRegister ? (
            <fieldset className="actions" style={{ border: 0, padding: 0, margin: '20px 0 0' }}>
              <legend className="label" style={{ marginBottom: 6 }}>
                {ADHESION_KIND_LABELS[c.adhesion.kind]}: la tua dichiarazione
                {c.adhesion.dueOn ? ` entro il ${formatDate(c.adhesion.dueOn)}` : ''}
              </legend>
              {c.adhesion.choices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  className="btn line"
                  aria-pressed={c.adhesion?.myChoice === choice}
                  onClick={() => void answer(choice)}
                >
                  {ADHESION_CHOICE_LABELS[choice]}
                </button>
              ))}
            </fieldset>
          ) : null}
          {askRead && isRecipient ? (
            <p className="label" style={{ marginTop: 8 }}>
              Con la presa visione la scuola sa che l’hai letta: resta registrata con data e ora.
            </p>
          ) : !c.readAt && !c.readOnPaperAt && !c.cancellation && isRecipient ? (
            <p className="label" style={{ marginTop: 8 }}>
              Questa circolare si firma sul foglio, in segreteria o in sala docenti: la segreteria
              lo registra qui.
            </p>
          ) : null}
        </article>
        {r ? (
          <Block
            title="Presa visione"
            hint={
              r.ackDueOn
                ? `Entro il ${formatDate(r.ackDueOn)}${r.pastDue ? ', scaduta' : ''}`
                : 'Aggiornata a ogni apertura'
            }
          >
            <Meter ratio={r.total ? r.read / r.total : 0} />
            {r.readOnPaper > 0 ? (
              <p className="label" style={{ marginTop: 10 }}>
                Nel registro {r.readInRegister}, sul foglio {r.readOnPaper}.
              </p>
            ) : null}
            {r.readInClass.length > 0 ? (
              <p className="label" style={{ marginTop: 10 }}>
                Letta in classe:{' '}
                {r.readInClass
                  .map(
                    (x) =>
                      `${className(x.classGroupId)} il ${formatDate(x.date)}${x.fromSlot ? `, ${ordinal(x.fromSlot)} ora` : ''}`,
                  )
                  .join('; ')}
              </p>
            ) : null}
            <h3 className="label" style={{ marginTop: 14, fontWeight: 600 }}>
              {r.unread > 0 ? `Non hanno ancora letto (${r.unread})` : 'Hanno letto tutti'}
            </h3>
            <ul className="plain todo-list">
              {r.recipients.map((x) => (
                <li key={x.userId} className="todo" style={{ padding: '8px 2px' }}>
                  <div className="what">{x.displayName}</div>
                  {x.readAt ? (
                    <span className="label">{formatInstant(x.readAt)}</span>
                  ) : x.where === 'paper' && x.paperRecord ? (
                    <span className="label">
                      sul foglio, {formatInstant(x.paperRecord.recordedAt)}
                    </span>
                  ) : (
                    <span className="tag amber">Da leggere</span>
                  )}
                </li>
              ))}
            </ul>
          </Block>
        ) : null}
      </div>
      {withdrawing ? (
        <CancelDialog
          title="Ritira la comunicazione"
          hint="Resta nel registro come ritirata, con il motivo: chi l’ha ricevuta lo vede."
          onClose={() => setWithdrawing(false)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(`/communications/${id}/cancel`, { method: 'POST', body: { reason } }),
                'Comunicazione ritirata',
              )
            ) {
              setWithdrawing(false);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
