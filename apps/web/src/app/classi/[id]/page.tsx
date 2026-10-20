'use client';

import {
  type AttendanceEvent,
  AttendanceEventSchema,
  type Enrollment,
  EnrollmentSchema,
  type Grade,
  GradeSchema,
  type Lesson,
  LessonSchema,
  NamedSchema,
  TeachingSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Header } from '@/components/header';
import { Message } from '@/components/message';
import { useSession } from '@/components/use-session';
import { ApiRequestError, api } from '@/lib/api';
import {
  ATTENDANCE_LABELS,
  formatDate,
  formatMinutes,
  GRADE_KIND_LABELS,
  todayIso,
} from '@/lib/format';

type Subject = z.infer<typeof NamedSchema>;

/** The class register for one day: lessons, students, absences, grades, notes. */
export default function ClassRegisterPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { me, schoolId, error } = useSession({ needsSchool: true });
  const [date, setDate] = useState(todayIso());
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [students, setStudents] = useState<Enrollment[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [attendance, setAttendance] = useState<AttendanceEvent[]>([]);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!schoolId || !me) return;
    const [lessonList, enrollments, allSubjects, teachings, dayAttendance] = await Promise.all([
      api(`/classes/${classId}/lessons?from=${date}&to=${date}`, {
        schoolId,
        schema: z.array(LessonSchema),
      }),
      api(`/classes/${classId}/enrollments?date=${date}`, {
        schoolId,
        schema: z.array(EnrollmentSchema),
      }),
      api('/subjects', { schoolId, schema: z.array(NamedSchema) }),
      api(`/teachings?classGroupId=${classId}`, { schoolId, schema: z.array(TeachingSchema) }),
      api(`/classes/${classId}/attendance?from=${date}&to=${date}`, {
        schoolId,
        schema: z.array(AttendanceEventSchema),
      }),
    ]);
    setAttendance(dayAttendance.filter((a) => !a.cancellation));
    const mine = new Set(
      teachings.filter((t) => t.teacherId === me.user.id).map((t) => t.subjectId),
    );
    setLessons(lessonList);
    setStudents(enrollments);
    setSubjects(allSubjects.filter((s) => mine.size === 0 || mine.has(s.id)));
    setGrades(await api(`/classes/${classId}/grades`, { schoolId, schema: z.array(GradeSchema) }));
  }, [classId, date, schoolId, me]);

  useEffect(() => {
    load().catch((e: Error) => setMessage({ kind: 'error', text: e.message }));
  }, [load]);

  async function act(path: string, body: unknown, success: string) {
    setMessage(null);
    try {
      await api(path, { method: 'POST', body, schoolId });
      setMessage({ kind: 'ok', text: success });
      await load();
    } catch (e) {
      setMessage({
        kind: 'error',
        text: e instanceof ApiRequestError ? e.message : 'Operazione non riuscita.',
      });
    }
  }

  function addLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void act(
      '/lessons',
      {
        classGroupId: classId,
        subjectId: form.get('subjectId'),
        date,
        slot: Number(form.get('slot')),
        topic: form.get('topic'),
        homework: form.get('homework') || undefined,
      },
      'Lezione firmata.',
    );
    event.currentTarget.reset();
  }

  function addGrade(event: FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void act(
      '/grades',
      {
        studentId,
        subjectId: form.get('subjectId'),
        date,
        kind: form.get('kind'),
        written: form.get('written'),
      },
      'Voto registrato.',
    );
    event.currentTarget.reset();
  }

  function addLate(event: FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void act(
      '/attendance-events',
      { studentId, date, kind: 'late_entry', minutes: Number(form.get('minutes')) },
      'Ritardo registrato.',
    );
  }

  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const studentId = String(form.get('studentId') ?? '');
    void act(
      '/notes',
      {
        classGroupId: classId,
        kind: form.get('kind'),
        date,
        text: form.get('text'),
        studentIds: studentId ? [studentId] : [],
        visibleToFamily: form.get('visibleToFamily') === 'on',
      },
      'Nota registrata.',
    );
    event.currentTarget.reset();
  }

  if (error)
    return (
      <main>
        <Message kind="error" text={error} />
      </main>
    );
  if (!me)
    return (
      <main>
        <p className="muted">Caricamento…</p>
      </main>
    );

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? 'Materia';

  return (
    <>
      <Header me={me} schoolId={schoolId} />
      <main>
        <p>
          <Link href="/scuola">← Classi</Link>
        </p>
        <h1>Registro di classe</h1>
        <label style={{ maxWidth: 220 }}>
          Giorno
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <Message kind={message?.kind ?? 'ok'} text={message?.text ?? null} />

        <h2>Lezioni del {formatDate(date)}</h2>
        {lessons.length === 0 ? <p className="muted">Nessuna lezione firmata.</p> : null}
        <ul>
          {lessons.map((l) => (
            <li key={l.id} className={l.cancellation ? 'cancelled' : undefined}>
              {l.slot}ª ora · {subjectName(l.subjectId)} — {l.topic || 'senza argomento'}
              {l.homework ? ` · Compiti: ${l.homework}` : ''}
            </li>
          ))}
        </ul>
        {subjects.length > 0 ? (
          <form className="card stack" onSubmit={addLesson} aria-label="Firma una lezione">
            <div className="row">
              <label>
                Materia
                <select name="subjectId" required>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ora
                <input
                  name="slot"
                  type="number"
                  min={1}
                  max={12}
                  defaultValue={1}
                  required
                  style={{ width: 90 }}
                />
              </label>
            </div>
            <label>
              Argomento
              <textarea name="topic" rows={2} />
            </label>
            <label>
              Compiti
              <input name="homework" />
            </label>
            <button type="submit">Firma la lezione</button>
          </form>
        ) : null}

        <h2>Studenti</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Studente</th>
                <th scope="col">Presenza</th>
                <th scope="col">Voto</th>
                <th scope="col">Voti</th>
              </tr>
            </thead>
            <tbody>
              {students.map((e) => (
                <tr key={e.id}>
                  <th scope="row">
                    <Link href={`/studenti/${e.studentId}`}>
                      {e.student.familyName} {e.student.givenName}
                    </Link>
                  </th>
                  <td>
                    <div className="stack">
                      {attendance
                        .filter((a) => a.studentId === e.studentId)
                        .map((a) => (
                          <span key={a.id} className="badge status-at_risk">
                            {ATTENDANCE_LABELS[a.kind]}
                            {a.minutes ? ` ${formatMinutes(a.minutes)}` : ''}
                          </span>
                        ))}
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          act(
                            '/attendance-events',
                            { studentId: e.studentId, date, kind: 'absence' },
                            'Assenza registrata.',
                          )
                        }
                      >
                        Assente
                      </button>
                      <form className="row" onSubmit={(ev) => addLate(ev, e.studentId)}>
                        <label>
                          Ritardo (min)
                          <input
                            name="minutes"
                            type="number"
                            min={1}
                            max={600}
                            required
                            style={{ width: 90 }}
                          />
                        </label>
                        <button type="submit" className="secondary">
                          Registra
                        </button>
                      </form>
                    </div>
                  </td>
                  <td>
                    <form className="stack" onSubmit={(ev) => addGrade(ev, e.studentId)}>
                      <select name="subjectId" aria-label="Materia" required>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <select name="kind" aria-label="Tipo di prova" defaultValue="oral">
                        {Object.entries(GRADE_KIND_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <input
                        name="written"
                        aria-label="Voto"
                        placeholder="es. 6+"
                        required
                        style={{ width: 90 }}
                      />
                      <button type="submit">Metti il voto</button>
                    </form>
                  </td>
                  <td>
                    {grades
                      .filter((g) => g.studentId === e.studentId)
                      .map((g) => (
                        <span
                          key={g.id}
                          className={g.cancellation ? 'cancelled' : undefined}
                          title={subjectName(g.subjectId)}
                        >
                          {g.written}{' '}
                        </span>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2>Nota</h2>
        <form className="card stack" onSubmit={addNote} aria-label="Scrivi una nota">
          <div className="row">
            <label>
              Tipo
              <select name="kind" defaultValue="didactic">
                <option value="didactic">Didattica</option>
                <option value="disciplinary">Disciplinare</option>
              </select>
            </label>
            <label>
              Studente
              <select name="studentId" defaultValue="">
                <option value="">Tutta la classe</option>
                {students.map((e) => (
                  <option key={e.id} value={e.studentId}>
                    {e.student.familyName} {e.student.givenName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Testo
            <textarea name="text" rows={3} required minLength={3} />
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
        </form>
      </main>
    </>
  );
}
