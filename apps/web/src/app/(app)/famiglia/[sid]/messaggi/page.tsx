'use client';

import { ConversationSummarySchema, CreatedResponseSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { z } from 'zod';
import { ConversationList, Thread } from '@/components/conversation';
import { useFamilyData } from '@/components/family';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/**
 * Messages between the family and the teachers of the class, with read receipts. The school
 * decides when one may write (right to disconnect): outside those hours the API says so.
 */
export default function FamilyMessagesPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const toast = useToast();
  const family = useFamilyData(sid);
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const { data, error, reload } = useLoad(
    () => call('/me/conversations', { schema: z.array(ConversationSummarySchema) }),
    [call],
  );
  const refresh = useCallback(() => void reload(), [reload]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const mine = data.filter((c) => c.studentId === sid);
  // The teachers of the class, from its timetable.
  const teachers = [
    ...new Map(
      (family.data?.timetable?.entries ?? []).map((e) => [
        e.teacherId,
        { id: e.teacherId, name: e.teacherName, subjects: e.subjectName },
      ]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name, 'it'));

  return (
    <>
      <div className="head">
        <h1 className="title">Messaggi</h1>
        <button type="button" className="btn" onClick={() => setWriting(true)}>
          Scrivi a un docente
        </button>
      </div>
      <p className="subtitle">
        Per le comunicazioni della scuola guarda gli avvisi; qui scrivi ai docenti della classe.
      </p>
      {writing ? (
        <form
          className="form card"
          style={{ padding: 16, marginTop: 16 }}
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
                    studentId: sid,
                    staffId: String(f.get('staffId')),
                    subject: String(f.get('subject')).trim(),
                    body: String(f.get('body')).trim(),
                  },
                })
              ).id;
            }, 'Messaggio inviato');
            if (ok) {
              setWriting(false);
              setOpen(id);
              void reload();
            }
          }}
        >
          {teachers.length === 0 ? (
            <p className="label">La classe non ha ancora l’orario: non so a chi puoi scrivere.</p>
          ) : null}
          <label className="field">
            A chi
            <select name="staffId" required>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}, {t.subjects}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Oggetto
            <input name="subject" required minLength={3} maxLength={200} />
          </label>
          <label className="field">
            Messaggio
            <textarea name="body" required maxLength={10000} />
          </label>
          <div className="actions">
            <button type="submit" className="btn accent">
              Invia
            </button>
            <button type="button" className="btn ghost" onClick={() => setWriting(false)}>
              Annulla
            </button>
          </div>
        </form>
      ) : null}
      {mine.length === 0 && !writing ? (
        <Empty title="Nessun messaggio.">
          Scrivi a un docente con «Scrivi a un docente»: ti risponde negli orari stabiliti dalla
          scuola.
        </Empty>
      ) : (
        <ConversationList items={mine} open={open} onOpen={setOpen} other={(c) => c.staffName} />
      )}
      {open ? <Thread key={open} id={open} onChanged={refresh} /> : null}
    </>
  );
}
