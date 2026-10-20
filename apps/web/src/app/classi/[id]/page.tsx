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
import { useParams } from 'next/navigation';
import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Toast, type ToastState } from '@/components/toast';
import { useSession } from '@/components/use-session';
import { ApiRequestError, api } from '@/lib/api';
import { GRADE_KIND_LABELS, todayIso } from '@/lib/format';
import { addDays, longDate } from '@/lib/grades';

type Subject = z.infer<typeof NamedSchema>;
const MIN_HOURS = 6;
const focusOnMount = (el: HTMLElement | null) => el?.focus();
const closeOnEscape = (close: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Escape') close();
};

/** The class register for one day, written straight into the table. */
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
  const [loaded, setLoaded] = useState(false);
  const [gradeFor, setGradeFor] = useState<string | null>(null);
  const [lateFor, setLateFor] = useState<string | null>(null);
  const [writingNote, setWritingNote] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const dateInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (!schoolId || !me) return;
    const o = { schoolId };
    const [classes, allSubjects, teachings, lessonList, enrollments, dayAttendance, noteList] =
      await Promise.all([
        api('/classes', { ...o, schema: z.array(ClassSchema) }),
        api('/subjects', { ...o, schema: z.array(NamedSchema) }),
        api(`/teachings?classGroupId=${classId}`, { ...o, schema: z.array(TeachingSchema) }),
        api(`/classes/${classId}/lessons?from=${date}&to=${date}`, {
          ...o,
          schema: z.array(LessonSchema),
        }),
        api(`/classes/${classId}/enrollments?date=${date}`, {
          ...o,
          schema: z.array(EnrollmentSchema),
        }),
        api(`/classes/${classId}/attendance?from=${date}&to=${date}`, {
          ...o,
          schema: z.array(AttendanceEventSchema),
        }),
        api(`/classes/${classId}/notes`, { ...o, schema: z.array(NoteSchema) }),
      ]);
    const mine = new Set(
      teachings.filter((t) => t.teacherId === me.user.id).map((t) => t.subjectId),
    );
    const usable = allSubjects.filter((s) => mine.size === 0 || mine.has(s.id));
    const current = subjectId || usable[0]?.id || '';
    setClassName(classes.find((c) => c.id === classId)?.name ?? '');
    setSubjects(usable);
    setSubjectId(current);
    setLessons(lessonList);
    setStudents(enrollments);
    setAttendance(dayAttendance.filter((a) => !a.cancellation));
    setNotes(noteList.filter((n) => n.date === date));
    setGrades(
      current
        ? await api(`/classes/${classId}/grades?subjectId=${current}`, {
            ...o,
            schema: z.array(GradeSchema),
          })
        : [],
    );
    setLoaded(true);
  }, [classId, date, schoolId, me, subjectId]);

  useEffect(() => {
    load().catch((e: Error) => setToast({ kind: 'error', text: e.message }));
  }, [load]);

  async function act(calls: [string, unknown][], done: string): Promise<boolean> {
    try {
      for (const [path, body] of calls) await api(path, { method: 'POST', body, schoolId });
      setToast({ kind: 'ok', text: done });
      await load();
      return true;
    } catch (e) {
      setToast({
        kind: 'error',
        text: e instanceof ApiRequestError ? e.message : 'Operazione non riuscita.',
      });
      return false;
    }
  }

  const correction = { reason: 'Corretto durante l’appello' };
  const eventsOf = (studentId: string) => attendance.filter((a) => a.studentId === studentId);
  const cancelAll = (studentId: string): [string, unknown][] =>
    eventsOf(studentId).map((a) => [`/attendance-events/${a.id}/cancel`, correction]);

  function setPresent(studentId: string) {
    if (eventsOf(studentId).length > 0) void act(cancelAll(studentId), 'Presente');
  }
  function setAbsent(studentId: string) {
    if (eventsOf(studentId).some((a) => a.kind === 'absence')) return;
    void act(
      [...cancelAll(studentId), ['/attendance-events', { studentId, date, kind: 'absence' }]],
      'Assenza registrata',
    );
  }
  async function submitLate(event: FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    const minutes = Number(new FormData(event.currentTarget).get('minutes'));
    if (
      await act(
        [
          ...cancelAll(studentId),
          ['/attendance-events', { studentId, date, kind: 'late_entry', minutes }],
        ],
        'Ritardo registrato',
      )
    ) {
      setLateFor(null);
    }
  }
  async function submitGrade(event: FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ok = await act(
      [
        [
          '/grades',
          { studentId, subjectId, date, kind: form.get('kind'), written: form.get('written') },
        ],
      ],
      'Voto registrato',
    );
    if (ok) setGradeFor(null);
  }
  function submitLesson(event: FormEvent<HTMLFormElement>, slot: number) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const topic = String(form.get('topic') ?? '').trim();
    if (!topic) return;
    void act(
      [
        [
          '/lessons',
          {
            classGroupId: classId,
            subjectId,
            date,
            slot,
            topic,
            homework: String(form.get('homework') ?? '').trim() || undefined,
          },
        ],
      ],
      `${slot}ª ora firmata`,
    );
  }
  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const studentId = String(form.get('studentId') ?? '');
    const ok = await act(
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
      'Nota registrata',
    );
    if (ok) setWritingNote(false);
  }

  if (error)
    return (
      <main className="page">
        <p className="message error">{error}</p>
      </main>
    );
  if (!me || !loaded)
    return (
      <main className="page">
        <p className="muted">Apro il registro…</p>
      </main>
    );

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? 'Altra materia';
  const hours = Array.from(
    { length: Math.max(MIN_HOURS, ...lessons.map((l) => l.slot)) },
    (_, i) => i + 1,
  );
  const absent = students.filter((s) =>
    eventsOf(s.studentId).some((a) => a.kind === 'absence'),
  ).length;
  const late = students.filter((s) =>
    eventsOf(s.studentId).some((a) => a.kind !== 'absence'),
  ).length;

  return (
    <AppShell me={me} schoolId={schoolId}>
      <main>
        <h1 className="title">{className}</h1>
        <dl className="props">
          <dt>Giorno</dt>
          <dd>
            <button
              type="button"
              className="ghost"
              aria-label="Giorno precedente"
              onClick={() => setDate(addDays(date, -1))}
            >
              ‹
            </button>
            <button
              type="button"
              className="ghost"
              style={{ color: 'var(--text)', fontWeight: 500 }}
              onClick={() => dateInput.current?.showPicker?.()}
            >
              {longDate(date)}
            </button>
            <input
              ref={dateInput}
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
            />
            <button
              type="button"
              className="ghost"
              aria-label="Giorno successivo"
              onClick={() => setDate(addDays(date, 1))}
            >
              ›
            </button>
            {date !== todayIso() ? (
              <button type="button" className="ghost" onClick={() => setDate(todayIso())}>
                Torna a oggi
              </button>
            ) : null}
          </dd>
          <dt>Materia</dt>
          <dd>
            {subjects.length > 1 ? (
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                aria-label="Materia"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : (
              subjectName(subjectId)
            )}
          </dd>
          <dt>Classe</dt>
          <dd>
            {students.length} studenti
            {absent ? (
              <span
                className="tag open"
                style={{ color: 'var(--red)', background: 'var(--red-soft)' }}
              >
                {absent} {absent === 1 ? 'assente' : 'assenti'}
              </span>
            ) : null}
            {late ? <span className="tag open">{late} in ritardo</span> : null}
          </dd>
        </dl>

        <section className="block" aria-labelledby="lessons-title">
          <div className="block-head">
            <h2 id="lessons-title">Lezioni</h2>
            <span className="muted">Scrivi l’argomento e premi Invio per firmare</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Ora</th>
                  <th scope="col">Materia</th>
                  <th scope="col">Argomento</th>
                  <th scope="col">Compiti</th>
                  <th scope="col" className="num">
                    Firma
                  </th>
                </tr>
              </thead>
              <tbody>
                {hours.map((slot) => {
                  const held = lessons.filter((l) => l.slot === slot && !l.cancellation);
                  if (held.length > 0) {
                    return held.map((l) => (
                      <tr key={l.id}>
                        <td className="slot">{slot}ª</td>
                        <td>{subjectName(l.subjectId)}</td>
                        <td>{l.topic || <span className="muted">Senza argomento</span>}</td>
                        <td>{l.homework ?? <span className="muted">Nessuno</span>}</td>
                        <td className="num signed-mark">
                          {l.signedBy.includes(me.user.id) ? 'Firmata da te' : 'Firmata'}
                        </td>
                      </tr>
                    ));
                  }
                  const formId = `lesson-${slot}`;
                  return (
                    <tr key={slot}>
                      <td className="slot">{slot}ª</td>
                      <td className="muted">
                        {subjectId ? subjectName(subjectId) : 'Nessuna cattedra'}
                      </td>
                      <td>
                        <form id={formId} onSubmit={(e) => submitLesson(e, slot)}>
                          <input
                            className="cell-input"
                            name="topic"
                            placeholder="Argomento"
                            aria-label={`Argomento della ${slot}ª ora`}
                            disabled={!subjectId}
                          />
                        </form>
                      </td>
                      <td>
                        <input
                          className="cell-input"
                          name="homework"
                          form={formId}
                          placeholder="Compiti"
                          aria-label={`Compiti della ${slot}ª ora`}
                          disabled={!subjectId}
                        />
                      </td>
                      <td className="num">
                        <button
                          type="submit"
                          form={formId}
                          className="outline"
                          disabled={!subjectId}
                        >
                          Firma
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="block" aria-labelledby="roll-title">
          <div className="block-head">
            <h2 id="roll-title">Appello e voti</h2>
            <span className="muted">
              {subjectName(subjectId)}: voti come sul registro, 7, 6+, 6½, 5/6
            </span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Studente</th>
                  <th scope="col">Presenza</th>
                  <th scope="col">Voti</th>
                  <th scope="col" className="num">
                    Media
                  </th>
                </tr>
              </thead>
              <tbody>
                {students.map((e) => {
                  const events = eventsOf(e.studentId);
                  const isAbsent = events.some((a) => a.kind === 'absence');
                  const lateEvent = events.find((a) => a.kind !== 'absence');
                  const own = grades.filter((g) => g.studentId === e.studentId);
                  const avg = average(own);
                  return (
                    <tr key={e.id} className={isAbsent ? 'is-absent' : undefined}>
                      <td className="name">
                        <a href={`/studenti/${e.studentId}`}>
                          {e.student.familyName} {e.student.givenName}
                        </a>
                      </td>
                      <td>
                        {lateFor === e.studentId ? (
                          <form
                            className="grades"
                            onSubmit={(ev) => submitLate(ev, e.studentId)}
                            onKeyDown={closeOnEscape(() => setLateFor(null))}
                          >
                            <input
                              ref={focusOnMount}
                              name="minutes"
                              type="number"
                              min={1}
                              max={300}
                              defaultValue={10}
                              className="grade-input"
                              aria-label="Minuti di ritardo"
                            />
                            <span className="muted">minuti</span>
                            <button type="submit">Registra</button>
                          </form>
                        ) : (
                          <fieldset className="presence">
                            <legend className="sr-only">Presenza di {e.student.givenName}</legend>
                            <button
                              type="button"
                              className="is-present"
                              aria-pressed={events.length === 0}
                              onClick={() => setPresent(e.studentId)}
                            >
                              Presente
                            </button>
                            <button
                              type="button"
                              className="is-absent"
                              aria-pressed={isAbsent}
                              onClick={() => setAbsent(e.studentId)}
                            >
                              Assente
                            </button>
                            <button
                              type="button"
                              className="is-late"
                              aria-pressed={Boolean(lateEvent)}
                              onClick={() => setLateFor(e.studentId)}
                            >
                              {lateEvent?.minutes ? `Ritardo ${lateEvent.minutes}′` : 'Ritardo'}
                            </button>
                          </fieldset>
                        )}
                      </td>
                      <td>
                        <div className="grades">
                          {own.map((g) => (
                            <span
                              key={g.id}
                              className={`grade${g.cancellation ? ' void' : g.value < 6 ? ' low' : ''}`}
                              title={`${GRADE_KIND_LABELS[g.kind]}, ${g.date}`}
                            >
                              {g.written}
                            </span>
                          ))}
                          {gradeFor === e.studentId ? (
                            <form
                              className="grades"
                              onSubmit={(ev) => submitGrade(ev, e.studentId)}
                              onKeyDown={closeOnEscape(() => setGradeFor(null))}
                            >
                              <input
                                ref={focusOnMount}
                                name="written"
                                className="grade-input"
                                placeholder="7"
                                aria-label={`Voto di ${e.student.givenName}`}
                                required
                              />
                              <select name="kind" defaultValue="oral" aria-label="Tipo di prova">
                                {Object.entries(GRADE_KIND_LABELS).map(([v, l]) => (
                                  <option key={v} value={v}>
                                    {l}
                                  </option>
                                ))}
                              </select>
                              <button type="submit">Salva</button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              className="ghost grade-add"
                              aria-label={`Aggiungi un voto a ${e.student.givenName}`}
                              disabled={!subjectId}
                              onClick={() => setGradeFor(e.studentId)}
                            >
                              +
                            </button>
                          )}
                        </div>
                      </td>
                      <td className={`num avg${avg !== null && avg < 6 ? ' low' : ''}`}>
                        {avg === null ? (
                          <span className="muted">—</span>
                        ) : (
                          avg.toLocaleString('it-IT', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="block" aria-labelledby="notes-title">
          <div className="block-head">
            <h2 id="notes-title">Note</h2>
            {writingNote ? null : (
              <button type="button" className="ghost" onClick={() => setWritingNote(true)}>
                Scrivi una nota
              </button>
            )}
          </div>
          {notes.length === 0 && !writingNote ? (
            <p className="muted" style={{ marginTop: 12 }}>
              Nessuna nota oggi.
            </p>
          ) : null}
          {notes.map((n) => (
            <div key={n.id} className={`note${n.kind === 'disciplinary' ? ' disciplinary' : ''}`}>
              <p>{n.text}</p>
              <p className="muted">
                {n.kind === 'disciplinary' ? 'Disciplinare' : 'Didattica'},{' '}
                {n.studentIds.length === 0
                  ? 'tutta la classe'
                  : students
                      .filter((s) => n.studentIds.includes(s.studentId))
                      .map((s) => `${s.student.givenName} ${s.student.familyName}`)
                      .join(', ')}
                {n.visibleToFamily ? '' : ', visibile solo ai docenti'}
              </p>
            </div>
          ))}
          {writingNote ? (
            <form
              className="composer"
              onSubmit={submitNote}
              onKeyDown={closeOnEscape(() => setWritingNote(false))}
              aria-label="Nuova nota"
            >
              <textarea
                ref={focusOnMount}
                name="text"
                rows={3}
                required
                minLength={3}
                placeholder="Scrivi la nota"
                aria-label="Testo della nota"
              />
              <div className="row">
                <select name="kind" defaultValue="didactic" aria-label="Tipo di nota">
                  <option value="didactic">Didattica</option>
                  <option value="disciplinary">Disciplinare</option>
                </select>
                <select name="studentId" defaultValue="" aria-label="Riguarda">
                  <option value="">Tutta la classe</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.studentId}>
                      {s.student.familyName} {s.student.givenName}
                    </option>
                  ))}
                </select>
                <label className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    name="visibleToFamily"
                    defaultChecked
                    style={{ minHeight: 'auto' }}
                  />{' '}
                  Visibile alle famiglie
                </label>
                <span style={{ flex: 1 }} />
                <button type="button" className="ghost" onClick={() => setWritingNote(false)}>
                  Annulla
                </button>
                <button type="submit">Registra la nota</button>
              </div>
            </form>
          ) : null}
        </section>
      </main>
      <Toast toast={toast} onDone={() => setToast(null)} />
    </AppShell>
  );
}

/** Weighted mean of the standing grades, two decimals; null with nothing to count. */
function average(grades: Grade[]): number | null {
  let total = 0;
  let weights = 0;
  for (const g of grades) {
    if (g.cancellation || g.weight <= 0) continue;
    total += g.value * g.weight;
    weights += g.weight;
  }
  return weights === 0 ? null : Math.round((total / weights) * 100) / 100;
}
