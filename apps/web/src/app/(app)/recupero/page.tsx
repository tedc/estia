'use client';

import {
  CandidateDebtSchema,
  CreatedResponseSchema,
  EnrollmentSchema,
  SUPPORT_COURSE_KINDS,
  SUPPORT_OUTCOMES,
  SupportCourseSchema,
  SupportCourseSummarySchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import {
  byName,
  formatDate,
  fullName,
  hours,
  SUPPORT_KIND_LABELS,
  SUPPORT_OUTCOME_LABELS,
  todayIso,
} from '@/lib/format';

/**
 * Corsi di recupero, sportelli and potenziamento: who is enrolled (also from the debts of the
 * final scrutinio), the register of each meeting with who was there, the outcome per student.
 */
export default function SupportCoursesPage() {
  const { call, me, can, subjectName, personName } = useSession();
  const { year } = useCurrentYear();
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { data, error, reload } = useLoad(
    () =>
      year
        ? call(`/support-courses?schoolYearId=${year.id}`, {
            schema: z.array(SupportCourseSummarySchema),
          })
        : Promise.resolve([]),
    [call, year?.id],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const courses = data
    .filter((c) => !c.cancellation && (can.office || c.teacherId === me.user.id))
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return (
    <>
      <PageHead
        title="Recupero e potenziamento"
        subtitle="Corsi di recupero, sportelli e potenziamento, con il registro degli incontri e l’esito"
        aside={
          can.office ? (
            <button
              type="button"
              className="btn"
              disabled={!year}
              onClick={() => setCreating(true)}
            >
              Nuovo corso
            </button>
          ) : null
        }
      />
      <div className="cols">
        <Block title={can.office ? 'Corsi dell’anno' : 'I miei corsi'} hint={`${courses.length}`}>
          {courses.length === 0 ? (
            <Empty title="Nessun corso.">
              {can.office
                ? 'Crea un corso con «Nuovo corso»: gli studenti con le carenze della materia compaiono tra i candidati.'
                : 'La segreteria crea i corsi e ti assegna come docente.'}
            </Empty>
          ) : (
            <ul className="plain todo-list">
              {courses.map((c) => (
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
                      onClick={() => setOpen(c.id)}
                      style={{ textAlign: 'left', fontWeight: 600 }}
                    >
                      {c.title}
                    </button>
                    <small>
                      {SUPPORT_KIND_LABELS[c.kind]}
                      {c.subjectId ? `, ${subjectName(c.subjectId)}` : ''},{' '}
                      {personName(c.teacherId)}. Dal {formatDate(c.startsOn)} al{' '}
                      {formatDate(c.endsOn)}
                    </small>
                  </div>
                  <span className="label num">
                    {c.enrolled}
                    {c.capacity ? `/${c.capacity}` : ''} iscritti
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Block>
        <div className="wide">
          {open ? (
            <CourseDetail key={open} id={open} onChanged={() => void reload()} />
          ) : (
            <p className="empty" style={{ marginTop: 32 }}>
              Apri un corso per il registro degli incontri.
            </p>
          )}
        </div>
      </div>
      {creating && year ? (
        <NewCourse
          schoolYearId={year.id}
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            setOpen(id);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

function NewCourse({
  schoolYearId,
  onClose,
  onDone,
}: {
  schoolYearId: string;
  onClose: () => void;
  onDone: (id: string) => void;
}) {
  const { call, directory } = useSession();
  const toast = useToast();
  const teachers = (directory?.members ?? []).filter((m) => m.role === 'teacher');
  return (
    <Dialog title="Nuovo corso" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const subjectId = String(f.get('subjectId') ?? '');
          const capacity = String(f.get('capacity') ?? '');
          let id = '';
          const ok = await toast.run(async () => {
            id = (
              await call('/support-courses', {
                method: 'POST',
                schema: CreatedResponseSchema,
                body: {
                  schoolYearId,
                  kind: String(f.get('kind')),
                  title: String(f.get('title')).trim(),
                  teacherId: String(f.get('teacherId')),
                  startsOn: String(f.get('startsOn')),
                  endsOn: String(f.get('endsOn')),
                  ...(subjectId ? { subjectId } : {}),
                  ...(capacity ? { capacity: Number(capacity) } : {}),
                },
              })
            ).id;
          }, 'Corso creato');
          if (ok) onDone(id);
        }}
      >
        <div className="form-row">
          <label className="field">
            Tipo
            <select name="kind">
              {SUPPORT_COURSE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {SUPPORT_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Materia (per recupero e sportello)
            <select name="subjectId" defaultValue="">
              <option value="">–</option>
              {(directory?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          Titolo
          <input name="title" required minLength={3} maxLength={200} />
        </label>
        <div className="form-row">
          <label className="field">
            Docente
            <select name="teacherId" required>
              {teachers.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Posti (facoltativo)
            <input type="number" name="capacity" min={1} max={500} />
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            Dal
            <input type="date" name="startsOn" required defaultValue={todayIso()} />
          </label>
          <label className="field">
            Al
            <input type="date" name="endsOn" required />
          </label>
        </div>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Crea il corso
        </button>
      </form>
    </Dialog>
  );
}

function CourseDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { call, myClasses } = useSession();
  const toast = useToast();
  const [dialog, setDialog] = useState<'session' | 'enroll' | null>(null);
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [course, candidates] = await Promise.all([
      call(`/support-courses/${id}`, { schema: SupportCourseSchema }),
      call(`/support-courses/${id}/candidates`, { schema: z.array(CandidateDebtSchema) }).catch(
        () => [],
      ),
    ]);
    return { course, candidates };
  }, [call, id]);
  async function act(path: string, body: unknown, done: string) {
    const ok = await toast.run(() => call(path, { method: 'POST', body }), done);
    if (ok) {
      setDialog(null);
      void reload();
      onChanged();
    }
  }
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const c = data.course;
  const enrolled = c.enrollments.filter((e) => !e.cancellation).sort(byName);
  const sessions = c.sessions
    .filter((s) => !s.cancellation)
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Block
      title={c.title}
      hint={`${sessions.length} incontri, ${hours(sessions.reduce((n, s) => n + s.durationMinutes, 0))}`}
      action={
        <div className="actions">
          <button type="button" className="btn small line" onClick={() => setDialog('enroll')}>
            Iscrivi
          </button>
          <button
            type="button"
            className="btn small"
            disabled={enrolled.length === 0}
            onClick={() => setDialog('session')}
          >
            Registra un incontro
          </button>
        </div>
      }
    >
      {data.candidates.length > 0 ? (
        <div className="callout accent" style={{ marginTop: 12 }}>
          <div style={{ flex: 1 }}>
            {data.candidates.length === 1
              ? 'Uno studente ha una carenza in questa materia e non è iscritto'
              : `${data.candidates.length} studenti hanno una carenza in questa materia e non sono iscritti`}
            : {data.candidates.map((d) => `${d.familyName} ${d.givenName}`).join(', ')}.
          </div>
          <button
            type="button"
            className="btn small"
            onClick={async () => {
              const ok = await toast.run(async () => {
                for (const d of data.candidates)
                  await call(`/support-courses/${id}/enrollments`, {
                    method: 'POST',
                    body: { studentId: d.studentId, debtId: d.debtId },
                  });
              }, 'Studenti con la carenza iscritti');
              if (ok) {
                void reload();
                onChanged();
              }
            }}
          >
            Iscrivili
          </button>
        </div>
      ) : null}
      {enrolled.length === 0 ? (
        <Empty title="Nessun iscritto.">Iscrivi gli studenti con «Iscrivi».</Empty>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Studente</th>
                <th scope="col" className="r">
                  Presenze
                </th>
                <th scope="col">Esito</th>
              </tr>
            </thead>
            <tbody>
              {enrolled.map((e) => (
                <tr key={e.id}>
                  <th scope="row">
                    {fullName(e)}
                    {e.debtId ? <div className="label">Per la carenza dello scrutinio</div> : null}
                  </th>
                  <td className="r num">
                    {e.attendance.attended}/{e.attendance.sessions}
                    {e.attendance.rate !== null ? (
                      <div className="label">{Math.round(e.attendance.rate * 100)}%</div>
                    ) : null}
                  </td>
                  <td>
                    <select
                      className="input small"
                      style={{ width: 'auto' }}
                      aria-label={`Esito di ${fullName(e)}`}
                      value={e.outcome ?? ''}
                      onChange={(ev) =>
                        ev.target.value &&
                        void act(
                          `/support-enrollments/${e.id}/outcome`,
                          { outcome: ev.target.value },
                          'Esito registrato',
                        )
                      }
                    >
                      <option value="">Da registrare</option>
                      {SUPPORT_OUTCOMES.map((o) => (
                        <option key={o} value={o}>
                          {SUPPORT_OUTCOME_LABELS[o]}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
      {sessions.length > 0 ? (
        <>
          <h3 className="label" style={{ fontWeight: 600, marginTop: 16 }}>
            Incontri
          </h3>
          <ul className="plain todo-list">
            {sessions.map((s) => (
              <li key={s.id} className="todo">
                <strong className="num" style={{ width: 90 }}>
                  {formatDate(s.date)}
                </strong>
                <div className="what">
                  {s.topic}
                  <small>{hours(s.durationMinutes)}</small>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {dialog === 'session' ? (
        <Dialog title="Registra un incontro" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void act(
                `/support-courses/${id}/sessions`,
                {
                  date: String(f.get('date')),
                  durationMinutes: Number(f.get('durationMinutes')),
                  topic: String(f.get('topic')).trim(),
                  presentEnrollmentIds: f.getAll('present').map(String),
                },
                'Incontro registrato',
              );
            }}
          >
            <div className="form-row">
              <label className="field">
                Giorno
                <input type="date" name="date" required defaultValue={today} max={today} />
              </label>
              <label className="field">
                Durata in minuti
                <input
                  type="number"
                  name="durationMinutes"
                  required
                  min={1}
                  max={480}
                  defaultValue={60}
                />
              </label>
            </div>
            <label className="field">
              Argomento
              <input name="topic" required minLength={3} maxLength={1000} />
            </label>
            <fieldset className="stack tight" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">Presenti (gli altri iscritti risultano assenti)</legend>
              {enrolled.map((e) => (
                <label key={e.id} className="check">
                  <input type="checkbox" name="present" value={e.id} defaultChecked /> {fullName(e)}
                </label>
              ))}
            </fieldset>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra
            </button>
          </form>
        </Dialog>
      ) : null}
      {dialog === 'enroll' ? (
        <EnrollDialog
          classes={myClasses}
          onClose={() => setDialog(null)}
          onEnroll={(studentId) =>
            void act(`/support-courses/${id}/enrollments`, { studentId }, 'Studente iscritto')
          }
        />
      ) : null}
    </Block>
  );
}

function EnrollDialog({
  classes,
  onClose,
  onEnroll,
}: {
  classes: { id: string; name: string }[];
  onClose: () => void;
  onEnroll: (studentId: string) => void;
}) {
  const { call } = useSession();
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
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
    <Dialog title="Iscrivi uno studente" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          onEnroll(String(new FormData(e.currentTarget).get('studentId')));
        }}
      >
        <label className="field">
          Classe
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            {classes.map((c) => (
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
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Iscrivi
        </button>
      </form>
    </Dialog>
  );
}
