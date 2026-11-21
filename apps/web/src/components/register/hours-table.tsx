'use client';

import {
  BooksIcon,
  ClockCounterClockwiseIcon,
  PencilSimpleIcon,
  SignatureIcon,
} from '@phosphor-icons/react';
import { type Lesson, StudyGroupSchema } from '@registro/contracts';
import { focusWhenReady } from '@registro/ui/focus';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Dialog, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  addDays,
  CLASS_EVENT_LABELS,
  formatDate,
  formatInstant,
  ordinal,
  SIGNATURE_ROLE_LABELS,
  shortDate,
  TAG_LABELS,
  todayIso,
  weekdayOf,
} from '@/lib/format';
import type { DayData } from './day-data';

/**
 * The hours of the day: who teaches, what was done, homework, signatures. An hour still to sign
 * is written straight in its row: topic, homework, Invio to sign.
 */
export function HoursTable({
  classId,
  date,
  data,
  selected,
  onSelect,
  onChanged,
  rollCallId,
}: {
  classId: string;
  date: string;
  data: DayData;
  selected: number;
  onSelect: (slot: number) => void;
  onChanged: () => void;
  /** The id of the roll call's heading: the chosen hour links there («Vai all’appello»). */
  rollCallId?: string;
}) {
  const { me, can, directory, personName, subjectName, call } = useSession();
  const toast = useToast();
  const [cancelling, setCancelling] = useState<{
    title: string;
    hint: string;
    path: string;
    done: string;
  } | null>(null);
  const [topicOf, setTopicOf] = useState<{ lesson: Lesson; correct: boolean } | null>(null);
  const today = todayIso();
  const cancelLesson = (lesson: Lesson) =>
    setCancelling({
      title: `Annulla la ${ordinal(lesson.slot)} ora del ${formatDate(lesson.date)}`,
      hint: 'La lezione resta nel registro come annullata, con il motivo, l’autore e la data.',
      path: `/lessons/${lesson.id}/cancel`,
      done: 'Lezione annullata',
    });
  const cancelAssignment = (a: Lesson['assignments'][number]) =>
    setCancelling({
      title: `Annulla il compito per ${shortDate(a.dueOn)}`,
      hint: 'Il compito sparisce dall’agenda di studenti e famiglie e resta nel registro come annullato.',
      path: `/homework-assignments/${a.id}/cancel`,
      done: 'Compito annullato',
    });
  const wd = weekdayOf(date);
  const myPosts = (directory?.teachings ?? []).filter(
    (t) => t.classGroupId === classId && t.teacherId === me.user.id,
  );
  const mySubjects = [...new Set(myPosts.map((t) => t.subjectId))];
  /** A post of a study group (religion, a language): its lessons are for the group only. */
  const groupOf = (subjectId: string) =>
    myPosts.find((t) => t.subjectId === subjectId && t.studyGroupId)?.studyGroupId ?? null;
  const groupIds = [
    ...new Set(
      [...myPosts.map((t) => t.studyGroupId), ...data.lessons.map((l) => l.studyGroupId)].filter(
        (g): g is string => Boolean(g),
      ),
    ),
  ];
  const { data: groups } = useLoad(
    () =>
      groupIds.length > 0
        ? call('/study-groups', { schema: z.array(StudyGroupSchema) })
        : Promise.resolve([]),
    [call, groupIds.length > 0],
  );
  const groupName = (id: string) => groups?.find((g) => g.id === id)?.name ?? 'gruppo';
  const live = data.lessons.filter((l) => !l.cancellation);
  const lastSlot = Math.max(
    6,
    ...live.map((l) => l.slot),
    ...data.timetable.entries.map((e) => e.slot),
  );
  const slots = Array.from({ length: lastSlot }, (_, i) => i + 1);

  async function sign(e: FormEvent<HTMLFormElement>, slot: number) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const topic = String(form.get('topic') ?? '').trim();
    const homework = String(form.get('homework') ?? '').trim();
    const dueOn = String(form.get('dueOn') ?? '');
    const tags = ['civic_education', 'orientation'].filter((t) => form.get(t) === 'on');
    const subjectId = String(form.get('subjectId'));
    const studyGroupId = groupOf(subjectId);
    const ok = await toast.run(
      () =>
        call('/lessons', {
          method: 'POST',
          body: {
            classGroupId: classId,
            ...(studyGroupId ? { studyGroupId } : {}),
            subjectId,
            date,
            slot,
            topic,
            assignments: homework && dueOn ? [{ text: homework, dueOn }] : [],
            tags,
          },
        }),
      `${ordinal(slot)} ora firmata`,
    );
    if (!ok) return;
    onChanged();
    // The form of this hour goes away: focus moves to the next hour still to sign, or to the
    // button of the hour just signed (A11Y-7).
    focusWhenReady(() => {
      const next = [...document.querySelectorAll<HTMLFormElement>('form[id^="sign-"]')].find(
        (f) => Number(f.id.slice(5)) > slot,
      );
      return (
        next?.querySelector<HTMLInputElement>('input[name="topic"]') ??
        document.querySelector<HTMLButtonElement>(`button[data-hour="${slot}"]`)
      );
    });
  }

  async function cosign(lesson: Lesson) {
    if (
      await toast.run(
        () => call(`/lessons/${lesson.id}/sign`, { method: 'POST', body: {} }),
        'Firma aggiunta',
      )
    )
      onChanged();
  }

  return (
    <Scroll>
      <table className="table">
        <caption className="sr-only">Ore della giornata con firme, argomenti e compiti</caption>
        <thead>
          <tr>
            <th scope="col">Ora</th>
            <th scope="col">Materia e docenti</th>
            <th scope="col">Argomento e attività</th>
            <th scope="col">Compiti</th>
            <th scope="col" className="r">
              Firma
            </th>
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => {
            const bell = data.bells[slot - 1];
            const planned = data.timetable.entries.filter(
              (e) => e.slot === slot && e.weekday === wd,
            );
            // Two groups may have a lesson in the same hour (religion and the alternative):
            // a teacher of a group sees the lesson of their group.
            const myGroup = planned
              .filter((p) => p.teacherId === me.user.id)
              .map((p) => groupOf(p.subjectId))
              .find(Boolean);
            const lesson =
              (myGroup
                ? live.find((l) => l.slot === slot && l.studyGroupId === myGroup)
                : live.find((l) => l.slot === slot && !l.studyGroupId)) ??
              (myGroup ? null : (live.find((l) => l.slot === slot) ?? null));
            const sub = data.substitutions.find((s) => s.slot === slot && !s.cancellation);
            const events = data.events.filter(
              (ev) =>
                !ev.cancellation &&
                (ev.fromSlot === null ||
                  (slot >= ev.fromSlot && slot <= (ev.toSlot ?? ev.fromSlot))),
            );
            const mySub = sub?.substituteId === me.user.id;
            const plannedMine = planned.some((p) => p.teacherId === me.user.id);
            const canSign =
              !lesson && (mySub || plannedMine || (planned.length === 0 && mySubjects.length > 0));
            const subjectChoices = mySub
              ? [sub?.subjectId ?? '']
              : plannedMine
                ? planned.filter((p) => p.teacherId === me.user.id).map((p) => p.subjectId)
                : mySubjects;
            const signedByMe = lesson?.signedBy.includes(me.user.id) ?? false;
            // The API decides; the window it reports only hides a button that would be refused.
            const canCorrect =
              lesson !== null && signedByMe && today <= lesson.topicCorrectableUntil;
            const iTeachHere = myPosts.length > 0 || mySub;
            return (
              <tr
                key={slot}
                className={[
                  'hour',
                  slot === selected ? 'focus' : '',
                  lesson ? 'hour-signed' : planned.length > 0 || canSign ? 'hour-todo' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {/* The hour changes only when its button is pressed: focus passing through a
                    row never moves the roll call to another hour (A11Y-6). */}
                <th scope="row" className="num" style={{ whiteSpace: 'nowrap' }}>
                  <button
                    type="button"
                    className="cellbtn"
                    data-hour={slot}
                    onClick={() => onSelect(slot)}
                    aria-pressed={slot === selected}
                  >
                    <span className="hour-n">{ordinal(slot)}</span>{' '}
                    <span className="hour-t">{bell?.startsAt}</span>
                    <span className="sr-only">, apri l’appello</span>
                  </button>
                  {slot === selected && rollCallId ? (
                    <a
                      href={`#${rollCallId}`}
                      className="hour-go"
                      onClick={(e) => {
                        e.preventDefault();
                        const heading = document.getElementById(rollCallId);
                        heading?.focus();
                        heading?.scrollIntoView({ block: 'start' });
                      }}
                    >
                      Vai all’appello
                    </a>
                  ) : null}
                </th>
                <td>
                  {lesson ? (
                    <>
                      {subjectName(lesson.subjectId)}{' '}
                      <Link
                        href={`/classi/${classId}/libri?materia=${lesson.subjectId}`}
                        className="label"
                        title="Libri di testo della materia"
                      >
                        <BooksIcon size={14} aria-hidden="true" />
                        <span className="sr-only">
                          Libri di testo di {subjectName(lesson.subjectId)}
                        </span>
                      </Link>
                      {lesson.studyGroupId ? (
                        <span className="tag" style={{ marginLeft: 6 }}>
                          Solo {groupName(lesson.studyGroupId)}
                        </span>
                      ) : null}
                      <br />
                      <span className="label">
                        {lesson.signatures
                          .map(
                            (s) =>
                              `${personName(s.teacherId)}${s.role === 'curricular' ? '' : ` (${SIGNATURE_ROLE_LABELS[s.role]})`}`,
                          )
                          .join(', ') || 'Senza firma'}
                      </span>
                    </>
                  ) : planned.length > 0 ? (
                    <>
                      {planned.map((p) => p.subjectName).join(' / ')}
                      <br />
                      <span className="label">
                        {sub
                          ? `${sub.substituteName} in supplenza per ${personName(sub.absentTeacherId)}`
                          : planned.map((p) => p.teacherName).join(', ')}
                      </span>
                    </>
                  ) : (
                    <span className="label">
                      {sub
                        ? `Supplenza: ${sub.substituteName}`
                        : data.timetable.entries.length === 0
                          ? 'Orario non caricato'
                          : 'Nessuna lezione in orario'}
                    </span>
                  )}
                </td>
                <td style={{ minWidth: 240 }}>
                  {lesson ? (
                    <>
                      {lesson.topic || <span className="label">Senza argomento</span>}
                      {lesson.topicHistory.length > 0 || canCorrect ? (
                        <div className="actions" style={{ marginTop: 4 }}>
                          {lesson.topicHistory.length > 0 ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              onClick={() => setTopicOf({ lesson, correct: false })}
                            >
                              <ClockCounterClockwiseIcon size={15} aria-hidden="true" />
                              Corretto ({lesson.topicHistory.length}{' '}
                              {lesson.topicHistory.length === 1 ? 'versione' : 'versioni'}{' '}
                              precedenti)
                            </button>
                          ) : null}
                          {canCorrect ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Correggi l’argomento della ${ordinal(lesson.slot)} ora`}
                              onClick={() => setTopicOf({ lesson, correct: true })}
                            >
                              <PencilSimpleIcon size={15} aria-hidden="true" />
                              Correggi
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                      {lesson.tags.length > 0 ? (
                        <div className="tags" style={{ marginTop: 4 }}>
                          {lesson.tags.map((t) => (
                            <span key={t} className="tag accent">
                              {TAG_LABELS[t]}, {lesson.durationMinutes / 60} h
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </>
                  ) : canSign ? (
                    <form
                      id={`sign-${slot}`}
                      onSubmit={(e) => void sign(e, slot)}
                      className="stack tight"
                    >
                      <input
                        name="topic"
                        className="inline-input"
                        placeholder="Scrivi l’argomento, poi Invio per firmare"
                        aria-label={`Argomento della ${ordinal(slot)} ora`}
                        maxLength={2000}
                      />
                      <div className="actions">
                        {subjectChoices.length > 1 ? (
                          <SelectField
                            label="Materia"
                            hideLabel
                            name="subjectId"
                            required
                            className="compact"
                            options={subjectChoices.map((s) => [s, subjectName(s)] as const)}
                          />
                        ) : (
                          <input type="hidden" name="subjectId" value={subjectChoices[0] ?? ''} />
                        )}
                        {subjectChoices.some((sub) => groupOf(sub)) ? (
                          <span className="tag">
                            Per il gruppo{' '}
                            {groupName(
                              groupOf(subjectChoices.find((sub) => groupOf(sub)) ?? '') ?? '',
                            )}
                          </span>
                        ) : null}
                        <label className="chip">
                          <input type="checkbox" name="civic_education" className="sr-only" />
                          Ed. civica
                        </label>
                        <label className="chip">
                          <input type="checkbox" name="orientation" className="sr-only" />
                          Orientamento
                        </label>
                      </div>
                    </form>
                  ) : null}
                  {events.length > 0 ? (
                    <div className="tags" style={{ marginTop: 4 }}>
                      {events.map((ev) => (
                        <span key={ev.id} className="tag">
                          {CLASS_EVENT_LABELS[ev.kind]}
                          {ev.communicationTitle ? `: ${ev.communicationTitle}` : ''}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </td>
                <td style={{ minWidth: 180 }}>
                  {lesson ? (
                    lesson.assignments.filter((a) => !a.cancellation).length > 0 ? (
                      lesson.assignments
                        .filter((a) => !a.cancellation)
                        .map((a) => (
                          <div key={a.id}>
                            {a.text}
                            <br />
                            <span className="tag">Per {shortDate(a.dueOn)}</span>{' '}
                            {signedByMe || can.office ? (
                              <button
                                type="button"
                                className="btn small ghost"
                                aria-label={`Annulla il compito per ${shortDate(a.dueOn)}`}
                                onClick={() => cancelAssignment(a)}
                              >
                                Annulla
                              </button>
                            ) : null}
                          </div>
                        ))
                    ) : (
                      (lesson.homework ?? <span className="label">Nessuno</span>)
                    )
                  ) : canSign ? (
                    <div className="stack tight">
                      <input
                        form={`sign-${slot}`}
                        name="homework"
                        className="inline-input"
                        placeholder="Compiti, se ce ne sono"
                        aria-label={`Compiti della ${ordinal(slot)} ora`}
                        maxLength={2000}
                      />
                      <DateField
                        form={`sign-${slot}`}
                        name="dueOn"
                        label="Per il"
                        className="compact inline-label"
                        defaultValue={addDays(date, weekdayOf(date) >= 5 ? 3 : 1)}
                        min={date}
                      />
                    </div>
                  ) : null}
                </td>
                <td className="r" style={{ whiteSpace: 'nowrap' }}>
                  {lesson ? (
                    <div className="stack tight" style={{ justifyItems: 'end' }}>
                      <span className="tag green">
                        <span className="dot" />
                        Firmata
                      </span>
                      {!signedByMe && iTeachHere ? (
                        <button
                          type="button"
                          className="btn small line"
                          onClick={() => void cosign(lesson)}
                        >
                          Aggiungi la firma
                        </button>
                      ) : null}
                      {signedByMe ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Annulla la ${ordinal(lesson.slot)} ora`}
                          onClick={() => cancelLesson(lesson)}
                        >
                          Annulla
                        </button>
                      ) : null}
                    </div>
                  ) : canSign ? (
                    <button type="submit" form={`sign-${slot}`} className="btn small accent">
                      <SignatureIcon size={15} weight="bold" aria-hidden="true" />
                      Firma
                    </button>
                  ) : sub ? (
                    <span className="tag amber">Supplenza assegnata</span>
                  ) : (
                    <span className="tag amber">
                      <span className="dot" />
                      Da firmare
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {topicOf ? (
        <TopicDialog
          lesson={topicOf.lesson}
          correct={topicOf.correct}
          personName={personName}
          onClose={() => setTopicOf(null)}
          onConfirm={async (topic) => {
            const ok = await toast.run(
              () =>
                call(`/lessons/${topicOf.lesson.id}/topic`, { method: 'POST', body: { topic } }),
              'Argomento corretto',
            );
            if (ok) {
              setTopicOf(null);
              onChanged();
            }
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={cancelling.title}
          hint={cancelling.hint}
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () => call(cancelling.path, { method: 'POST', body: { reason } }),
              cancelling.done,
            );
            if (ok) {
              setCancelling(null);
              onChanged();
            }
          }}
        />
      ) : null}
    </Scroll>
  );
}

/**
 * The topic of a lesson with its previous versions (REG-3); who signed it corrects it within the
 * school's window. The previous text stays in the register, with who replaced it and when.
 */
function TopicDialog({
  lesson,
  correct,
  personName,
  onClose,
  onConfirm,
}: {
  lesson: Lesson;
  correct: boolean;
  personName: (id: string) => string;
  onClose: () => void;
  onConfirm: (topic: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={`Argomento della ${ordinal(lesson.slot)} ora del ${formatDate(lesson.date)}`}
      onClose={onClose}
    >
      {correct ? (
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await onConfirm(String(new FormData(e.currentTarget).get('topic') ?? '').trim());
            setBusy(false);
          }}
        >
          <p className="label">
            Puoi correggerlo fino al {formatDate(lesson.topicCorrectableUntil)}. Il testo di prima
            resta nel registro, con il tuo nome e l’ora della correzione.
          </p>
          <label className="field">
            Argomento
            <textarea
              name="topic"
              required
              minLength={1}
              maxLength={2000}
              rows={3}
              defaultValue={lesson.topic}
            />
          </label>
          <div className="actions">
            <button type="submit" className="btn accent" disabled={busy}>
              Salva la correzione
            </button>
            <button type="button" className="btn ghost" onClick={onClose}>
              Lascia com’è
            </button>
          </div>
        </form>
      ) : (
        <p className="doc">{lesson.topic || 'Senza argomento'}</p>
      )}
      {lesson.topicHistory.length > 0 ? (
        <>
          <h3 className="label" style={{ marginTop: 16 }}>
            Versioni precedenti
          </h3>
          <ol className="todo-list">
            {[...lesson.topicHistory].reverse().map((v) => (
              <li key={v.changedAt} className="todo">
                <span>{v.topic || 'Senza argomento'}</span>
                <span className="label">
                  Sostituito da {personName(v.changedBy)} il {formatInstant(v.changedAt)}
                </span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </Dialog>
  );
}

/** Acts are never deleted: they are cancelled with a reason (AGENTS.md, rule 2). */
export function CancelDialog({
  title,
  hint,
  confirm = 'Annulla l’atto',
  label = 'Motivo',
  onClose,
  onConfirm,
}: {
  title: string;
  hint?: string;
  /** The text of the confirming button. */
  confirm?: string;
  /** The label of the reason field. */
  label?: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await onConfirm(String(new FormData(e.currentTarget).get('reason') ?? '').trim());
          setBusy(false);
        }}
      >
        {hint ? <p className="label">{hint}</p> : null}
        <label className="field">
          {label}
          <input name="reason" required minLength={3} maxLength={500} />
        </label>
        <div className="actions">
          <button type="submit" className="btn danger" disabled={busy}>
            {confirm}
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Lascia com’è
          </button>
        </div>
      </form>
    </Dialog>
  );
}
