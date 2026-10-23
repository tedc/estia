'use client';

import {
  ConversationSummarySchema,
  CreatedResponseSchema,
  EnrollmentSchema,
  MessageReportSchema,
  MessagingSettingsSchema,
} from '@registro/contracts';
import { useCallback, useState } from 'react';
import { z } from 'zod';
import { ConversationList, Thread } from '@/components/conversation';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { byName, formatInstant, fullName, todayIso, WEEKDAYS, WEEKDAYS_SHORT } from '@/lib/format';

/**
 * The teacher's messages with the families, with read receipts. The presidenza also handles the
 * messages reported to it and sets the hours in which one may write.
 */
export default function StaffMessagesPage() {
  const { call, can } = useSession();
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'new' | 'hours' | null>(null);
  const [handling, setHandling] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [conversations, reports, hours] = await Promise.all([
      call('/me/conversations', { schema: z.array(ConversationSummarySchema) }),
      can.presidenza
        ? call('/message-reports', { schema: z.array(MessageReportSchema) }).catch(() => [])
        : Promise.resolve([]),
      call('/school/messaging-settings', { schema: MessagingSettingsSchema }),
    ]);
    return { conversations, reports, hours };
  }, [call, can.presidenza]);
  const refresh = useCallback(() => void reload(), [reload]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const unread = data.conversations.reduce((n, c) => n + c.unread, 0);
  const pendingReports = data.reports.filter((r) => !r.handledAt);

  return (
    <>
      <PageHead
        title="Messaggi"
        subtitle={`Con le famiglie degli studenti delle tue classi: ${
          data.hours.weekdays.length
            ? `${data.hours.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ')}, dalle ${data.hours.from} alle ${data.hours.to}`
            : 'la scuola non ha giorni in cui si può scrivere'
        }`}
        aside={
          <div className="actions">
            <div className="stats">
              <Stat label="Da leggere" value={unread} tone={unread ? 'amber' : undefined} />
            </div>
            {can.presidenza ? (
              <button type="button" className="btn line" onClick={() => setDialog('hours')}>
                Orari dei messaggi
              </button>
            ) : null}
            <button type="button" className="btn" onClick={() => setDialog('new')}>
              Scrivi a una famiglia
            </button>
          </div>
        }
      />
      {pendingReports.length > 0 ? (
        <Block title="Segnalazioni alla dirigenza" hint={`${pendingReports.length}`}>
          <ul className="plain todo-list">
            {pendingReports.map((r) => (
              <li key={r.id} className="todo">
                <div className="what">
                  {r.reason}
                  <small>Segnalato il {formatInstant(r.createdAt)}</small>
                </div>
                <button
                  type="button"
                  className="btn small line"
                  onClick={() => setOpen(r.conversationId)}
                >
                  Leggi la conversazione
                </button>
                <button type="button" className="btn small" onClick={() => setHandling(r.id)}>
                  Gestita
                </button>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      <div className="cols">
        <Block title="Conversazioni" hint={`${data.conversations.length}`}>
          {data.conversations.length === 0 ? (
            <Empty title="Nessun messaggio.">
              Le famiglie ti scrivono dal loro registro; tu scrivi a una famiglia con «Scrivi a una
              famiglia».
            </Empty>
          ) : (
            <ConversationList
              items={data.conversations}
              open={open}
              onOpen={setOpen}
              other={(c) => `Famiglia di ${c.studentName}`}
            />
          )}
        </Block>
        <div className="wide">
          {open ? (
            <Thread key={open} id={open} onChanged={refresh} />
          ) : (
            <p className="empty" style={{ marginTop: 32 }}>
              Apri una conversazione per leggerla e rispondere.
            </p>
          )}
        </div>
      </div>
      {dialog === 'new' ? (
        <NewConversation
          onClose={() => setDialog(null)}
          onDone={(id) => {
            setDialog(null);
            setOpen(id);
            void reload();
          }}
        />
      ) : null}
      {dialog === 'hours' ? (
        <Dialog title="Orari dei messaggi" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await toast.run(
                  () =>
                    call('/school/messaging-settings', {
                      method: 'POST',
                      body: {
                        weekdays: f.getAll('weekdays').map(Number),
                        from: String(f.get('from')),
                        to: String(f.get('to')),
                      },
                    }),
                  'Orari salvati',
                )
              ) {
                setDialog(null);
                void reload();
              }
            }}
          >
            <p className="label">
              Diritto alla disconnessione: fuori da questi orari famiglie e docenti non possono
              scriversi.
            </p>
            <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">Giorni</legend>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <label key={d} className="check">
                  <input
                    type="checkbox"
                    name="weekdays"
                    value={d}
                    defaultChecked={data.hours.weekdays.includes(d)}
                  />{' '}
                  {WEEKDAYS[d]}
                </label>
              ))}
            </fieldset>
            <div className="form-row">
              <label className="field">
                Dalle
                <input type="time" name="from" defaultValue={data.hours.from} required />
              </label>
              <label className="field">
                Alle
                <input type="time" name="to" defaultValue={data.hours.to} required />
              </label>
            </div>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Salva
            </button>
          </form>
        </Dialog>
      ) : null}
      {handling ? (
        <CancelDialog
          title="Chiudi la segnalazione"
          hint="Scrivi che cosa è stato fatto: resta registrato."
          confirm="Segna come gestita"
          label="Esito"
          onClose={() => setHandling(null)}
          onConfirm={async (outcome) => {
            if (
              await toast.run(
                () =>
                  call(`/message-reports/${handling}/handle`, {
                    method: 'POST',
                    body: { outcome },
                  }),
                'Segnalazione gestita',
              )
            ) {
              setHandling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function NewConversation({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (id: string) => void;
}) {
  const { call, myClasses } = useSession();
  const toast = useToast();
  const [classId, setClassId] = useState(myClasses[0]?.id ?? '');
  const today = todayIso();
  const { data } = useLoad(
    () =>
      classId
        ? call(`/classes/${classId}/enrollments?date=${today}`, {
            schema: z.array(EnrollmentSchema),
          })
        : Promise.resolve([]),
    [call, classId, today],
  );
  return (
    <Dialog title="Scrivi a una famiglia" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          let id = '';
          const ok = await toast.run(async () => {
            id = (
              await call('/conversations', {
                method: 'POST',
                schema: CreatedResponseSchema,
                body: {
                  studentId: String(f.get('studentId')),
                  subject: String(f.get('subject')).trim(),
                  body: String(f.get('body')).trim(),
                },
              })
            ).id;
          }, 'Messaggio inviato alla famiglia');
          if (ok) onDone(id);
        }}
      >
        <div className="form-row">
          <label className="field">
            Classe
            <select value={classId} onChange={(e) => setClassId(e.target.value)}>
              {myClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Studente
            <select name="studentId" required>
              {[...(data ?? [])]
                .sort((a, b) => byName(a.student, b.student))
                .map((x) => (
                  <option key={x.studentId} value={x.studentId}>
                    {fullName(x.student)}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <label className="field">
          Oggetto
          <input name="subject" required minLength={3} maxLength={200} />
        </label>
        <label className="field">
          Messaggio
          <textarea name="body" required maxLength={10000} />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Invia
        </button>
      </form>
    </Dialog>
  );
}
