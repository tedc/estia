'use client';

import { CommunicationSchema } from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { Empty, ErrorNote, Loading, PageHead, Segmented } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant } from '@/lib/format';

/** Communications received, unread first; staff can write a new one and follow what they sent. */
export default function CommunicationsPage() {
  const { call, can } = useSession();
  const [filter, setFilter] = useState<'unread' | 'all' | 'sent'>('all');
  const { data, error, reload } = useLoad(
    () =>
      call(filter === 'sent' ? '/me/communications/sent' : '/me/communications', {
        schema: z.array(CommunicationSchema),
      }),
    [call, filter === 'sent'],
  );
  const sentView = filter === 'sent';
  // Signed on the paper sheet counts as read (HYB-3).
  const items = (data ?? []).map((c) => ({ ...c, readAt: c.readAt ?? c.readOnPaperAt ?? null }));
  const unread = sentView ? [] : items.filter((c) => !c.readAt && !c.cancellation);
  const list = items
    .filter((c) => filter !== 'unread' || (!c.readAt && !c.cancellation))
    .sort(
      (a, b) =>
        Number(Boolean(a.readAt)) - Number(Boolean(b.readAt)) ||
        b.publishedAt.localeCompare(a.publishedAt),
    );
  return (
    <>
      <PageHead
        title="Comunicazioni"
        subtitle={
          data
            ? sentView
              ? 'Quelle che hai pubblicato: apri una comunicazione per vedere chi l’ha letta.'
              : unread.length > 0
                ? `${unread.length} da leggere: la presa visione resta registrata con data e ora.`
                : 'Hai letto tutto.'
            : undefined
        }
        aside={
          <div className="actions">
            <Segmented
              label="Mostra"
              value={filter}
              onChange={setFilter}
              options={[
                ['all', 'Tutte'],
                ['unread', 'Da leggere'],
                ...(can.staff ? ([['sent', 'Inviate']] as const) : []),
              ]}
            />
            {can.staff ? (
              <Link className="btn" href="/comunicazioni/nuova">
                Nuova comunicazione
              </Link>
            ) : null}
          </div>
        }
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty
          title={
            filter === 'unread'
              ? 'Nessuna comunicazione da leggere.'
              : sentView
                ? 'Non hai ancora pubblicato comunicazioni.'
                : 'Nessuna comunicazione.'
          }
        >
          Qui arrivano circolari e avvisi della scuola e dei docenti.
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 16 }}>
          {list.map((c) => (
            <li key={c.id} className="todo">
              <span
                className={`kind${c.readAt || c.cancellation ? '' : ' amber'}`}
                aria-hidden="true"
              >
                {c.readAt ? '✓' : '•'}
              </span>
              <div className="what">
                <Link
                  href={`/comunicazioni/${c.id}`}
                  style={{ color: 'inherit', fontWeight: c.readAt ? 400 : 600 }}
                >
                  {c.title}
                </Link>
                <small>
                  {c.authorName}, {formatInstant(c.publishedAt)}
                  {c.scope === 'school'
                    ? ' · tutta la scuola'
                    : c.scope === 'class'
                      ? ' · classe'
                      : ''}
                  {c.cancellation ? ' · ritirata' : ''}
                </small>
              </div>
              {c.cancellation ? (
                <span className="tag">Ritirata</span>
              ) : sentView ? (
                <span className="tag">Inviata</span>
              ) : c.readAt ? (
                <span className="tag green">Letta</span>
              ) : (
                <span className="tag amber">Da leggere</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
