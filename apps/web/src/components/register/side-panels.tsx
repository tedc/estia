'use client';

import {
  type Communication,
  CommunicationSchema,
  NoteCategoryListSchema,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Meter } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CLASS_EVENT_LABELS, hours, noteLabel, ordinal, shortDate, TAG_LABELS } from '@/lib/format';
import type { DayData } from './day-data';
import { CancelDialog } from './hours-table';

/** Class register annotations of the day: assemblies, strikes, trips, drills, notices read. */
export function Annotations({
  classId,
  date,
  data,
  onChanged,
}: {
  classId: string;
  date: string;
  data: DayData;
  onChanged: () => void;
}) {
  const { call, personName, me } = useSession();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const events = data.events.filter((e) => !e.cancellation);
  return (
    <Block
      title="Annotazioni del giorno"
      action={
        <button type="button" className="btn small ghost" onClick={() => setAdding(true)}>
          Aggiungi
        </button>
      }
    >
      {events.length === 0 ? (
        <p className="empty">
          Nessuna annotazione. Assemblee, scioperi, uscite e circolari lette si segnano qui.
        </p>
      ) : (
        <ul className="plain todo-list">
          {events.map((e) => (
            <li key={e.id} className="todo">
              <div className="what">
                {CLASS_EVENT_LABELS[e.kind]}
                {e.communicationTitle ? `: ${e.communicationTitle}` : ''}
                <small>
                  {e.fromSlot
                    ? `${ordinal(e.fromSlot)}${e.toSlot && e.toSlot !== e.fromSlot ? `–${ordinal(e.toSlot)}` : ''} ora`
                    : 'Tutto il giorno'}
                  , {personName(e.authorId)}
                  {e.note ? `. ${e.note}` : ''}
                </small>
              </div>
              {e.authorId === me.user.id ? (
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => setCancelling(e.id)}
                >
                  Annulla
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <AnnotationDialog
          classId={classId}
          date={date}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            onChanged();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla l’annotazione"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/class-events/${cancelling}/cancel`, { method: 'POST', body: { reason } }),
                'Annotazione annullata',
              )
            ) {
              setCancelling(null);
              onChanged();
            }
          }}
        />
      ) : null}
    </Block>
  );
}

function AnnotationDialog({
  classId,
  date,
  onClose,
  onSaved,
}: {
  classId: string;
  date: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [kind, setKind] = useState('class_assembly');
  const [communications, setCommunications] = useState<Communication[]>([]);
  useEffect(() => {
    call('/me/communications', { schema: z.array(CommunicationSchema) })
      .then((list) => setCommunications(list.filter((c) => !c.cancellation)))
      .catch(() => setCommunications([]));
  }, [call]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const from = String(form.get('fromSlot') ?? '');
    const to = String(form.get('toSlot') ?? '');
    const note = String(form.get('note') ?? '').trim();
    const ok = await toast.run(
      () =>
        call('/class-events', {
          method: 'POST',
          body: {
            classGroupId: classId,
            date,
            kind,
            ...(from ? { fromSlot: Number(from) } : {}),
            ...(to || from ? { toSlot: Number(to || from) } : {}),
            ...(note ? { note } : {}),
            ...(kind === 'communication_read'
              ? { communicationId: form.get('communicationId') }
              : {}),
          },
        }),
      'Annotazione registrata',
    );
    if (ok) onSaved();
  }
  const slots = Array.from({ length: 8 }, (_, i) => i + 1);
  return (
    <Dialog title="Nuova annotazione" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <SelectField
          label="Che cosa"
          value={kind}
          onChange={setKind}
          options={Object.entries(CLASS_EVENT_LABELS)}
        />
        {kind === 'communication_read' ? (
          <SelectField
            label="Comunicazione letta"
            name="communicationId"
            required
            options={communications.map((c) => [c.id, c.title] as const)}
          />
        ) : null}
        <div className="form-row">
          <SelectField
            label="Dalla"
            name="fromSlot"
            defaultValue=""
            options={[
              ['', 'Tutto il giorno'],
              ...slots.map((s) => [String(s), `${ordinal(s)} ora`] as const),
            ]}
          />
          <SelectField
            label="Alla"
            name="toSlot"
            defaultValue=""
            options={[['', '–'], ...slots.map((s) => [String(s), `${ordinal(s)} ora`] as const)]}
          />
        </div>
        <label className="field">
          Nota{kind === 'other' ? ' (obbligatoria)' : ''}
          <input name="note" maxLength={2000} required={kind === 'other'} />
        </label>
        <div className="actions">
          <button type="submit" className="btn accent">
            Registra
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annulla
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Disciplinary and didactic notes of the day, with a quick way to write one. */
export function DayNotes({
  classId,
  date,
  data,
  onChanged,
}: {
  classId: string;
  date: string;
  data: DayData;
  onChanged: () => void;
}) {
  const [writing, setWriting] = useState(false);
  const notes = data.notes.filter((n) => n.date === date && !n.cancellation);
  const { personName } = useSession();
  const name = (id: string) => {
    const e = data.enrollments.find((x) => x.studentId === id);
    return e ? `${e.student.familyName} ${e.student.givenName}` : 'Studente';
  };
  return (
    <Block
      title="Note del giorno"
      action={
        <button type="button" className="btn small ghost" onClick={() => setWriting(true)}>
          Scrivi una nota
        </button>
      }
    >
      {notes.length === 0 ? (
        <p className="empty">Nessuna nota oggi.</p>
      ) : (
        <div className="stack" style={{ marginTop: 12 }}>
          {notes.map((n) => (
            <div key={n.id} className={`note${n.countsAsDisciplinary ? ' red' : ''}`}>
              <p>{n.text}</p>
              <p className="label">
                {noteLabel(n)},{' '}
                {n.studentIds.length ? n.studentIds.map(name).join(', ') : 'tutta la classe'},{' '}
                {personName(n.authorId)}
                {n.visibleToFamily ? '' : ', non visibile alle famiglie'}
              </p>
            </div>
          ))}
        </div>
      )}
      {writing ? (
        <NoteDialog
          classId={classId}
          date={date}
          students={data.enrollments.map((e) => ({
            id: e.studentId,
            name: `${e.student.familyName} ${e.student.givenName}`,
          }))}
          onClose={() => setWriting(false)}
          onSaved={() => {
            setWriting(false);
            onChanged();
          }}
        />
      ) : null}
    </Block>
  );
}

export function NoteDialog({
  classId,
  date,
  students,
  onClose,
  onSaved,
}: {
  classId: string;
  date: string;
  students: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  // The school's categories in use; without any, the two kinds of the register. A failed load
  // is shown, never read as «no categories»: the note would skip the school's choice.
  const {
    data: categories,
    error: categoriesError,
    reload: reloadCategories,
  } = useLoad(
    () =>
      call('/note-categories', { schema: NoteCategoryListSchema }).then((list) =>
        list.filter((c) => !c.archived),
      ),
    [call],
  );
  const ready = categories !== null && !categoriesError;
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);
  const chosen = categories?.find((c) => c.id === categoryId) ?? categories?.[0] ?? null;
  useEffect(() => {
    if (chosen) setVisible(chosen.visibleToFamily);
  }, [chosen]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready) return;
    const form = new FormData(e.currentTarget);
    const ok = await toast.run(
      () =>
        call('/notes', {
          method: 'POST',
          body: {
            classGroupId: classId,
            ...(chosen ? { categoryId: chosen.id } : { kind: form.get('kind') }),
            date,
            text: String(form.get('text') ?? '').trim(),
            studentIds: form.getAll('studentIds').map(String),
            visibleToFamily: visible,
          },
        }),
      'Nota registrata',
    );
    if (ok) onSaved();
  }
  return (
    <Dialog title="Nuova nota" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {categoriesError ? (
          <ErrorNote error={categoriesError} retry={() => void reloadCategories()} />
        ) : !categories ? (
          <Loading rows={1} />
        ) : chosen ? (
          <SelectField
            label="Categoria"
            name="categoryId"
            value={chosen.id}
            onChange={(id) => setCategoryId(id)}
            options={categories.map((c) => [c.id, c.label] as const)}
          />
        ) : (
          <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">Tipo</legend>
            <label className="check">
              <input type="radio" name="kind" value="didactic" defaultChecked /> Didattica
            </label>
            <label className="check">
              <input type="radio" name="kind" value="disciplinary" /> Disciplinare
            </label>
          </fieldset>
        )}
        <label className="field">
          Testo
          <textarea name="text" required minLength={3} maxLength={4000} />
        </label>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Studenti (nessuno: tutta la classe)</legend>
          <div className="tags" style={{ marginTop: 6, maxHeight: 160, overflowY: 'auto' }}>
            {students.map((s) => (
              <div key={s.id} style={{ width: 'calc(50% - 4px)' }}>
                <Checkbox name="studentIds" value={s.id}>
                  {s.name}
                </Checkbox>
              </div>
            ))}
          </div>
        </fieldset>
        <Checkbox name="visibleToFamily" checked={visible} onChange={setVisible}>
          Visibile alle famiglie
        </Checkbox>
        <div className="actions">
          <button type="submit" className="btn accent" disabled={!ready}>
            Registra la nota
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annulla
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Educazione civica and orientation: done against required, and who did them. */
export function MandatoryHours({ data }: { data: Pick<DayData, 'hours'> }) {
  if (!data.hours) return null;
  return (
    <Block title="Ore obbligatorie" hint="Anno in corso">
      <div className="stack" style={{ marginTop: 14, gap: 18 }}>
        {data.hours.requirements.map((r) => {
          const ratio = r.requiredMinutes ? r.doneMinutes / r.requiredMinutes : 0;
          return (
            <div key={r.tag}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>{TAG_LABELS[r.tag]}</span>
                <strong className="num">
                  {hours(r.doneMinutes)}
                  {r.requiredMinutes ? ` / ${hours(r.requiredMinutes)}` : ''}
                </strong>
              </div>
              {r.requiredMinutes ? <Meter ratio={ratio} /> : null}
              <div className="label" style={{ marginTop: 4 }}>
                {r.byTeacher.length > 0
                  ? r.byTeacher.map((t) => `${t.teacherName} ${hours(t.minutes)}`).join(', ')
                  : 'Nessuna ora ancora: si contano dalle lezioni segnate.'}
              </div>
            </div>
          );
        })}
      </div>
    </Block>
  );
}

export function DueHomework({ data }: { data: DayData }) {
  const { subjectName } = useSession();
  const items = data.agenda.assignments;
  return (
    <Block title="Compiti in scadenza" hint="Prossimi 7 giorni">
      {items.length === 0 ? (
        <Empty title="Nessun compito in scadenza." />
      ) : (
        <ul className="plain todo-list">
          {items.map((a) => (
            <li key={a.id} className="todo">
              <div className="what">
                {subjectName(a.subjectId)}: {a.text}
                <small>Per {shortDate(a.dueOn)}</small>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}
