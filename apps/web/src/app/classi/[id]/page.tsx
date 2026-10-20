'use client';

import {
  type AttendanceEvent,
  AttendanceEventSchema,
  ClassSchema,
  type Enrollment,
  EnrollmentSchema,
  type Grade,
  GradeSchema,
  type Lesson,
  LessonSchema,
  NamedSchema,
  type Note,
  NoteSchema,
  TeachingSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Header } from '@/components/header';
import { Message } from '@/components/message';
import { useSession } from '@/components/use-session';
import { ApiRequestError, api } from '@/lib/api';
import { GRADE_KIND_LABELS, todayIso } from '@/lib/format';
import { addDays, longDate, penClass } from '@/lib/grades';

type Subject = z.infer<typeof NamedSchema>;
type Open =
  | { kind: 'grade' | 'late'; studentId: string }
  | { kind: 'lesson'; slot: number }
  | { kind: 'note' }
  | null;
const MIN_HOURS = 6;
// Forms open on a click: move focus into them so keyboard and screen-reader users follow.
const focusOnOpen = (el: HTMLElement | null) => el?.focus();

/** The class register for one day: hours to sign, roll call, grades in pen, notes. */
export default function ClassRegisterPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { me, schoolId, error } = useSession({ needsSchool: true });
  const [date, setDate] = useState(todayIso());
  const [className, setClassName] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [students, setStudents] = useState<Enrollment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceEvent[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [open, setOpen] = useState<Open>(null);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const dateInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (!schoolId || !me) return;
    const opts = { schoolId };
    const [classes, allSubjects, teachings, lessonList, enrollments, dayAttendance, noteList] =
      await Promise.all([
        api('/classes', { ...opts, schema: z.array(ClassSchema) }),
        api('/subjects', { ...opts, schema: z.array(NamedSchema) }),
        api(`/teachings?classGroupId=${classId}`, { ...opts, schema: z.array(TeachingSchema) }),
        api(`/classes/${classId}/lessons?from=${date}&to=${date}`, {
          ...opts,
          schema: z.array(LessonSchema),
        }),
        api(`/classes/${classId}/enrollments?date=${date}`, {
          ...opts,
          schema: z.array(EnrollmentSchema),
        }),
        api(`/classes/${classId}/attendance?from=${date}&to=${date}`, {
          ...opts,
          schema: z.array(AttendanceEventSchema),
        }),
        api(`/classes/${classId}/notes`, { ...opts, schema: z.array(NoteSchema) }),
      ]);
    const mine = new Set(
      teachings.filter((t) => t.teacherId === me.user.id).map((t) => t.subjectId),
    );
    const usable = allSubjects.filter((s) => mine.size === 0 || mine.has(s.id));
    setClassName(classes.find((c) => c.id === classId)?.name ?? '');
    setSubjects(usable);
    const current = subjectId || usable[0]?.id || '';
    setSubjectId(current);
    setLessons(lessonList);
    setStudents(enrollments);
    setAttendance(dayAttendance.filter((a) => !a.cancellation));
    setNotes(noteList.filter((n) => n.date === date));
    setLoaded(true);
    setGrades(
      current
        ? await api(`/classes/${classId}/grades?subjectId=${current}`, {
            ...opts,
            schema: z.array(GradeSchema),
          })
        : [],
    );
  }, [classId, date, schoolId, me, subjectId]);

  useEffect(() => {
    load().catch((e: Error) => setMessage({ kind: 'error', text: e.message }));
  }, [load]);

  async function act(calls: [string, unknown][], success: string) {
    setMessage(null);
    try {
      for (const [path, body] of calls) await api(path, { method: 'POST', body, schoolId });
      setMessage({ kind: 'ok', text: success });
      setOpen(null);
      await load();
    } catch (e) {
      setMessage({
        kind: 'error',
        text: e instanceof ApiRequestError ? e.message : 'Operazione non riuscita.',
      });
    }
  }

  const correction = { reason: 'Corretto durante l’appello' };
  const eventsOf = (studentId: string) => attendance.filter((a) => a.studentId === studentId);
  const cancelAll = (studentId: string) =>
    eventsOf(studentId).map(
      (a) => [`/attendance-events/${a.id}/cancel`, correction] as [string, unknown],
    );

  function markPresent(studentId: string) {
    if (eventsOf(studentId).length === 0) return;
    void act(cancelAll(studentId), 'Presenza corretta.');
  }
  function markAbsent(studentId: string) {
    if (eventsOf(studentId).some((a) => a.kind === 'absence')) return;
    void act(
      [...cancelAll(studentId), ['/attendance-events', { studentId, date, kind: 'absence' }]],
      'Assenza registrata.',
    );
  }
  function submitLate(event: FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    const minutes = Number(new FormData(event.currentTarget).get('minutes'));
    void act(
      [
        ...cancelAll(studentId),
        ['/attendance-events', { studentId, date, kind: 'late_entry', minutes }],
      ],
      'Ritardo registrato.',
    );
  }
  function submitGrade(event: FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void act(
      [
        [
          '/grades',
          { studentId, subjectId, date, kind: form.get('kind'), written: form.get('written') },
        ],
      ],
      'Voto registrato.',
    );
  }
  function submitLesson(event: FormEvent<HTMLFormElement>, slot: number) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void act(
      [
        [
          '/lessons',
          {
            classGroupId: classId,
            subjectId,
            date,
            slot,
            topic: form.get('topic'),
            homework: form.get('homework') || undefined,
          },
        ],
      ],
      `${slot}ª ora firmata.`,
    );
  }
  function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const studentId = String(form.get('studentId') ?? '');
    void act(
      [
        [
          '/notes',
          {
            classGroupId: classId,
            kind: form.get('kind'),
            date,
            text: form.get('text'),
            studentIds: studentId ? [studentId] : [],
            visibleToFamily: form.get('visibleToFamily') === 'on',
          },
        ],
      ],
      'Nota registrata.',
    );
  }

  if (error)
    return (
      <main>
        <Message kind="error" text={error} />
      </main>
    );
  if (!me || !loaded)
    return (
      <main>
        <p className="muted">Caricamento del registro…</p>
      </main>
    );

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? 'Altra materia';
  const lastSlot = Math.max(MIN_HOURS, ...lessons.map((l) => l.slot));
  const absent = students.filter((s) =>
    eventsOf(s.studentId).some((a) => a.kind === 'absence'),
  ).length;
  const late = students.filter((s) =>
    eventsOf(s.studentId).some((a) => a.kind !== 'absence'),
  ).length;

  return (
    <>
      <Header me={me} schoolId={schoolId} />
      <main>
        <p>
          <Link href="/scuola">Le mie classi</Link>
        </p>
        <div className="section-head">
          <h1>{className || 'Classe'}</h1>
          <div className="day-nav">
            <button
              type="button"
              className="quiet"
              aria-label="Giorno precedente"
              onClick={() => setDate(addDays(date, -1))}
            >
              ‹
            </button>
            <button
              type="button"
              className="link"
              onClick={() => dateInput.current?.showPicker?.()}
              aria-label="Scegli il giorno"
            >
              <strong>{longDate(date)}</strong>
            </button>
            <input
              ref={dateInput}
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              tabIndex={-1}
              aria-hidden="true"
            />
            <button
              type="button"
              className="quiet"
              aria-label="Giorno successivo"
              onClick={() => setDate(addDays(date, 1))}
            >
              ›
            </button>
            {date !== todayIso() ? (
              <button type="button" className="link" onClick={() => setDate(todayIso())}>
                Oggi
              </button>
            ) : null}
          </div>
        </div>
        {subjects.length > 1 ? (
          <label style={{ maxWidth: 320 }}>
            Materia
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="muted">{subjectName(subjectId)}</p>
        )}
        <Message kind={message?.kind ?? 'ok'} text={message?.text ?? null} />

        <section className="section" aria-labelledby="hours-title">
          <div className="section-head">
            <h2 id="hours-title">Ore di lezione</h2>
          </div>
          <div className="hours">
            {Array.from({ length: lastSlot }, (_, i) => i + 1).map((slot) => {
              const held = lessons.filter((l) => l.slot === slot && !l.cancellation);
              return (
                <div key={slot} className={`hour${held.length ? ' signed' : ''}`}>
                  <span className="slot">{slot}ª ora</span>
                  {held.map((l) => (
                    <div key={l.id}>
                      <div className="subject">{subjectName(l.subjectId)}</div>
                      <div className="topic">{l.topic || 'Argomento non indicato'}</div>
                      {l.homework ? <div className="topic muted">Compiti: {l.homework}</div> : null}
                    </div>
                  ))}
                  {held.length === 0 && subjectId ? (
                    <button
                      type="button"
                      className="quiet sign"
                      onClick={() => setOpen({ kind: 'lesson', slot })}
                    >
                      Firma
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
          {open?.kind === 'lesson' ? (
            <form
              className="inline-form"
              onSubmit={(e) => submitLesson(e, open.slot)}
              aria-label={`Firma la ${open.slot}ª ora`}
            >
              <label style={{ flex: '2 1 280px' }}>
                Argomento della {open.slot}ª ora
                <input name="topic" required ref={focusOnOpen} />
              </label>
              <label style={{ flex: '1 1 200px' }}>
                Compiti
                <input name="homework" />
              </label>
              <button type="submit">Firma la {open.slot}ª ora</button>
              <button type="button" className="link" onClick={() => setOpen(null)}>
                Annulla
              </button>
            </form>
          ) : null}
        </section>

        <section className="section" aria-labelledby="roll-title">
          <div className="section-head">
            <h2 id="roll-title">Appello</h2>
            <span className="muted">
              {students.length - absent} presenti su {students.length}
              {absent ? `, ${absent} ${absent === 1 ? 'assente' : 'assenti'}` : ''}
              {late ? `, ${late} in ritardo` : ''}
            </span>
          </div>
          <div className="roll">
            {students.map((e) => {
              const events = eventsOf(e.studentId);
              const isAbsent = events.some((a) => a.kind === 'absence');
              const lateEvent = events.find((a) => a.kind !== 'absence');
              const studentGrades = grades.filter((g) => g.studentId === e.studentId);
              return (
                <div key={e.id} className={`student${isAbsent ? ' absent' : ''}`}>
                  <div className="name">
                    <Link href={`/studenti/${e.studentId}`}>
                      {e.student.familyName} {e.student.givenName}
                    </Link>
                  </div>
                  <fieldset className="presence">
                    <legend className="sr-only">Presenza di {e.student.givenName}</legend>
                    <button
                      type="button"
                      className="is-present"
                      aria-pressed={events.length === 0}
                      onClick={() => markPresent(e.studentId)}
                    >
                      Presente
                    </button>
                    <button
                      type="button"
                      className="is-absent"
                      aria-pressed={isAbsent}
                      onClick={() => markAbsent(e.studentId)}
                    >
                      Assente
                    </button>
                    <button
                      type="button"
                      className="is-late"
                      aria-pressed={Boolean(lateEvent)}
                      onClick={() => setOpen({ kind: 'late', studentId: e.studentId })}
                    >
                      {lateEvent?.minutes ? `Ritardo ${lateEvent.minutes}′` : 'Ritardo'}
                    </button>
                  </fieldset>
                  <div className="grades">
                    {studentGrades.map((g) => (
                      <span
                        key={g.id}
                        className={penClass(g.value, Boolean(g.cancellation))}
                        title={`${GRADE_KIND_LABELS[g.kind]}, ${g.date}`}
                      >
                        {g.written}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="quiet"
                    disabled={!subjectId}
                    onClick={() => setOpen({ kind: 'grade', studentId: e.studentId })}
                  >
                    Voto
                  </button>

                  {open?.kind === 'grade' && open.studentId === e.studentId ? (
                    <form
                      className="inline-form"
                      onSubmit={(ev) => submitGrade(ev, e.studentId)}
                      aria-label={`Voto a ${e.student.givenName}`}
                    >
                      <label>
                        Voto
                        <input
                          name="written"
                          className="grade-input"
                          placeholder="7"
                          required
                          ref={focusOnOpen}
                        />
                      </label>
                      <label>
                        Prova
                        <select name="kind" defaultValue="oral">
                          {Object.entries(GRADE_KIND_LABELS).map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button type="submit">Registra il voto</button>
                      <button type="button" className="link" onClick={() => setOpen(null)}>
                        Annulla
                      </button>
                      <span className="muted">Scrivi come sul registro: 7, 6+, 6½, 5/6, 7-</span>
                    </form>
                  ) : null}
                  {open?.kind === 'late' && open.studentId === e.studentId ? (
                    <form
                      className="inline-form"
                      onSubmit={(ev) => submitLate(ev, e.studentId)}
                      aria-label={`Ritardo di ${e.student.givenName}`}
                    >
                      <label>
                        Minuti di ritardo
                        <input
                          name="minutes"
                          type="number"
                          min={1}
                          max={300}
                          defaultValue={10}
                          required
                          ref={focusOnOpen}
                          style={{ width: 110 }}
                        />
                      </label>
                      <button type="submit">Registra il ritardo</button>
                      <button type="button" className="link" onClick={() => setOpen(null)}>
                        Annulla
                      </button>
                    </form>
                  ) : null}
                </div>
              );
            })}
            {students.length === 0 ? (
              <p className="muted">Nessuno studente iscritto in questa data.</p>
            ) : null}
          </div>
        </section>

        <section className="section" aria-labelledby="notes-title">
          <div className="section-head">
            <h2 id="notes-title">Note del giorno</h2>
            <button type="button" className="quiet" onClick={() => setOpen({ kind: 'note' })}>
              Scrivi una nota
            </button>
          </div>
          {notes.length === 0 && open?.kind !== 'note' ? (
            <p className="muted">Nessuna nota.</p>
          ) : null}
          {notes.map((n) => (
            <p key={n.id} className={`note${n.kind === 'disciplinary' ? ' disciplinary' : ''}`}>
              {n.text}
              <span className="muted">
                {' '}
                (
                {n.studentIds.length === 0
                  ? 'tutta la classe'
                  : students
                      .filter((s) => n.studentIds.includes(s.studentId))
                      .map((s) => s.student.givenName)
                      .join(', ')}
                {n.visibleToFamily ? '' : ', solo docenti'})
              </span>
            </p>
          ))}
          {open?.kind === 'note' ? (
            <form className="inline-form" onSubmit={submitNote} aria-label="Scrivi una nota">
              <label>
                Tipo
                <select name="kind" defaultValue="didactic">
                  <option value="didactic">Didattica</option>
                  <option value="disciplinary">Disciplinare</option>
                </select>
              </label>
              <label>
                Riguarda
                <select name="studentId" defaultValue="">
                  <option value="">Tutta la classe</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.studentId}>
                      {s.student.familyName} {s.student.givenName}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ flex: '1 1 100%' }}>
                Testo
                <textarea name="text" rows={3} required minLength={3} ref={focusOnOpen} />
              </label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                <input
                  type="checkbox"
                  name="visibleToFamily"
                  defaultChecked
                  style={{ minHeight: 'auto' }}
                />{' '}
                Visibile alle famiglie
              </label>
              <button type="submit">Registra la nota</button>
              <button type="button" className="link" onClick={() => setOpen(null)}>
                Annulla
              </button>
            </form>
          ) : null}
        </section>
      </main>
    </>
  );
}
