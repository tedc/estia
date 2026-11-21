'use client';

import { CreatedResponseSchema, MyDeliverySchema } from '@registro/contracts';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { DELIVERY_STATE_LABELS, formatDate } from '@/lib/format';

/**
 * What the office asked the person to hand in (DOC-4), with the deadline and where it stands:
 * «Compila» opens the document prefilled by the register, «Apri» the one already begun, where
 * «Consegna» sends it to the office inside the register.
 */
export function MyDeliveries({
  onOpen,
  changes,
}: {
  onOpen: (id: string) => void;
  /** Changes when a document changes elsewhere on the page: the list reloads. */
  changes: number;
}) {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/delivery-campaigns/mine', { schema: z.array(MyDeliverySchema) }),
    [call, changes],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={2} />;
  if (data.length === 0) return null;

  async function compile(templateId: string, objectId: string) {
    let id = '';
    const ok = await toast.run(async () => {
      id = (
        await call('/documents', {
          method: 'POST',
          schema: CreatedResponseSchema,
          body: { kind: 'custom', templateId, objectId },
        })
      ).id;
    }, 'Bozza preparata con i dati del registro');
    if (ok) {
      void reload();
      onOpen(id);
    }
  }

  return (
    <Block title="Da consegnare alla segreteria" hint={`${data.length}`}>
      <ul className="plain todo-list">
        {data.map((d) => {
          const state = DELIVERY_STATE_LABELS[d.state];
          const what = [d.title, d.className, d.subjectName].filter(Boolean).join(', ');
          return (
            <li key={`${d.campaignId}-${d.objectId}`} className="todo">
              <div className="what">
                {what}
                <small>
                  {' '}
                  entro il {formatDate(d.deadline)} ·{' '}
                  <span className={`tag ${state?.tone ?? ''}`}>{state?.label ?? d.state}</span>
                  {d.returnReason ? ` · da cambiare: ${d.returnReason}` : ''}
                </small>
              </div>
              {d.documentId ? (
                <button
                  type="button"
                  className="btn small line"
                  aria-label={`Apri: ${what}`}
                  onClick={() => onOpen(d.documentId as string)}
                >
                  Apri
                </button>
              ) : d.channel === 'paper' ? null : (
                <button
                  type="button"
                  className="btn small accent"
                  aria-label={`Compila: ${what}`}
                  onClick={() => void compile(d.templateId, d.objectId)}
                >
                  Compila
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Block>
  );
}
