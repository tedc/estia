'use client';

import { ConversationSchema, type ConversationSummary } from '@registro/contracts';
import { useEffect, useRef, useState } from 'react';
import { formatInstant } from '@/lib/format';
import { CancelDialog } from './register/hours-table';
import { useSession } from './session';
import { useToast } from './toast';
import { ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

/** The list of conversations, newest first, with the unread count; one is open at a time. */
export function ConversationList({
  items,
  open,
  onOpen,
  other,
}: {
  items: ConversationSummary[];
  open: string | null;
  onOpen: (id: string) => void;
  /** Who is on the other side, as the reader sees it. */
  other: (c: ConversationSummary) => string;
}) {
  const sorted = [...items].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  return (
    <ul className="plain todo-list">
      {sorted.map((c) => (
        <li
          key={c.id}
          className="todo"
          style={c.id === open ? { background: 'var(--hover)' } : undefined}
        >
          <div className="what">
            <button
              type="button"
              className="cellbtn"
              aria-current={c.id === open ? 'true' : undefined}
              onClick={() => onOpen(c.id)}
              style={{ textAlign: 'left', fontWeight: c.unread ? 600 : 400 }}
            >
              {c.subject}
            </button>
            <small>
              {other(c)}, {formatInstant(c.lastMessageAt)}
            </small>
          </div>
          {c.unread ? <span className="tag amber">{c.unread} da leggere</span> : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * One conversation: the messages with their read receipts, the reply, and the report to the
 * presidenza. Opening it marks the other side's messages as read.
 */
export function Thread({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { call, me } = useSession();
  const toast = useToast();
  const [reporting, setReporting] = useState<string | null>(null);
  const marked = useRef(new Set<string>());
  const { data, error, reload } = useLoad(
    () => call(`/conversations/${id}`, { schema: ConversationSchema }),
    [call, id],
  );

  useEffect(() => {
    if (!data) return;
    const unread = data.messages.filter(
      (m) => !m.readAt && m.authorId !== me.user.id && !marked.current.has(m.id),
    );
    if (unread.length === 0) return;
    for (const m of unread) marked.current.add(m.id);
    void Promise.all(
      unread.map((m) => call(`/messages/${m.id}/read`, { method: 'POST', body: {} })),
    )
      .then(onChanged)
      .catch(() => undefined);
  }, [data, call, me.user.id, onChanged]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  return (
    <section aria-label={`Conversazione: ${data.subject}`} style={{ marginTop: 24 }}>
      <h2 style={{ fontSize: 17, fontWeight: 600 }}>{data.subject}</h2>
      <ol className="plain stack" style={{ marginTop: 12 }}>
        {data.messages.map((m) => {
          const mine = m.authorId === me.user.id;
          return (
            <li
              key={m.id}
              className="card"
              style={{
                padding: '10px 14px',
                marginLeft: mine ? 'auto' : 0,
                maxWidth: '85%',
                background: mine ? 'var(--accent-soft)' : undefined,
              }}
            >
              <p className="label">
                {mine ? 'Tu' : m.authorName}, {formatInstant(m.sentAt)}
              </p>
              <p style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{m.body}</p>
              <div className="actions" style={{ marginTop: 6, justifyContent: 'space-between' }}>
                <span className="label">
                  {mine
                    ? m.readBy.length
                      ? `Letto ${formatInstant(m.readBy[0]?.readAt ?? '')}`
                      : 'Non ancora letto'
                    : ''}
                </span>
                {!mine ? (
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Segnala alla dirigenza il messaggio di ${m.authorName} del ${formatInstant(m.sentAt)}`}
                    onClick={() => setReporting(m.id)}
                  >
                    Segnala
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <form
        className="form"
        style={{ marginTop: 16 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const body = String(new FormData(form).get('body')).trim();
          if (!body) return;
          const ok = await toast.run(
            () => call(`/conversations/${id}/messages`, { method: 'POST', body: { body } }),
            'Messaggio inviato',
          );
          if (ok) {
            form.reset();
            void reload();
            onChanged();
          }
        }}
      >
        <label className="field">
          Rispondi
          <textarea name="body" required maxLength={10000} style={{ minHeight: 90 }} />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Invia
        </button>
      </form>
      {reporting ? (
        <CancelDialog
          title="Segnala il messaggio alla dirigenza"
          hint="La presidenza potrà leggere la conversazione e decidere che cosa fare."
          confirm="Segnala"
          label="Perché lo segnali"
          onClose={() => setReporting(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(`/messages/${reporting}/report`, { method: 'POST', body: { reason } }),
                'Segnalazione inviata alla dirigenza',
              )
            )
              setReporting(null);
          }}
        />
      ) : null}
    </section>
  );
}
