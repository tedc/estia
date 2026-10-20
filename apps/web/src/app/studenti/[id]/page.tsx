'use client';

import { type StudentOverview, StudentOverviewSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Header } from '@/components/header';
import { Message } from '@/components/message';
import { useSession } from '@/components/use-session';
import { ApiRequestError, api } from '@/lib/api';
import { ATTENDANCE_LABELS, formatDate, formatMinutes, GRADE_KIND_LABELS } from '@/lib/format';
import { penClass } from '@/lib/grades';

const VALIDITY_TEXT = {
  ok: 'Nei limiti per la validità dell’anno.',
  at_risk: 'Vicino al limite: parlane con il coordinatore.',
  over_limit: 'Oltre il limite: l’anno è a rischio, salvo deroghe.',
  unknown: 'La scuola non ha ancora indicato il monte ore della classe.',
} as const;

export default function StudentPage() {
  const { id: studentId } = useParams<{ id: string }>();
  const { me, schoolId, error } = useSession({ needsSchool: true });
  const [overview, setOverview] = useState<StudentOverview | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const roles = me?.schools.find((s) => s.schoolId === schoolId)?.effectiveRoles ?? [];
  const isGuardian = roles.includes('guardian');

  const load = useCallback(async () => {
    if (!schoolId) return;
    setOverview(
      await api(`/students/${studentId}/overview`, { schoolId, schema: StudentOverviewSchema }),
    );
  }, [schoolId, studentId]);

  useEffect(() => {
    load().catch((e: Error) => setMessage({ kind: 'error', text: e.message }));
  }, [load]);

  async function justify(event: FormEvent<HTMLFormElement>, attendanceEventId: string) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason');
    try {
      await api('/justifications', {
        method: 'POST',
        body: { attendanceEventId, reason },
        schoolId,
      });
      setMessage({ kind: 'ok', text: 'Giustificazione inviata.' });
      await load();
    } catch (e) {
      setMessage({
        kind: 'error',
        text: e instanceof ApiRequestError ? e.message : 'Invio non riuscito.',
      });
    }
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

  return (
    <>
      <Header me={me} schoolId={schoolId} />
      <main>
        <p>
          <Link href="/scuola">Indietro</Link>
        </p>
        <Message kind={message?.kind ?? 'ok'} text={message?.text ?? null} />
        {!overview ? (
          <p className="muted">Caricamento…</p>
        ) : (
          <>
            <h1>
              {overview.student.givenName} {overview.student.familyName}
            </h1>

            <section className="section" aria-labelledby="averages-title">
              <h2 id="averages-title" className="section-head">
                Medie
              </h2>
              {overview.averages.length === 0 ? <p className="muted">Ancora nessun voto.</p> : null}
              <div className="averages">
                {overview.averages.map((a) => (
                  <div key={a.subjectId} className="average">
                    <div>{a.subjectName}</div>
                    <span className={a.average === null ? 'pen void' : penClass(a.average, false)}>
                      {a.average?.toLocaleString('it-IT', { maximumFractionDigits: 2 }) ?? '—'}
                    </span>
                    <span className="muted">
                      {a.gradeCount === 1 ? '1 voto' : `${a.gradeCount} voti`}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="section" aria-labelledby="grades-title">
              <h2 id="grades-title" className="section-head">
                Voti
              </h2>
              <table className="ledger">
                <thead>
                  <tr>
                    <th scope="col">Giorno</th>
                    <th scope="col">Materia</th>
                    <th scope="col">Prova</th>
                    <th scope="col">Voto</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.grades.map((g) => (
                    <tr key={g.id}>
                      <td>{formatDate(g.date)}</td>
                      <td>
                        {overview.averages.find((a) => a.subjectId === g.subjectId)?.subjectName ??
                          'Materia'}
                      </td>
                      <td>{GRADE_KIND_LABELS[g.kind]}</td>
                      <td>
                        <span className={penClass(g.value, Boolean(g.cancellation))}>
                          {g.written}
                        </span>
                        {g.cancellation ? (
                          <span className="muted"> annullato: {g.cancellation.reason}</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="section" aria-labelledby="attendance-title">
              <div className="section-head">
                <h2 id="attendance-title">Presenze</h2>
                <span className="muted">
                  {formatMinutes(overview.validity.countedAbsentMinutes)} di assenza
                  {overview.validity.allowedAbsentMinutes !== null
                    ? ` su ${formatMinutes(overview.validity.allowedAbsentMinutes)} consentite per la validità dell’anno`
                    : ''}
                </span>
              </div>
              {overview.validity.allowedAbsentMinutes ? (
                <div
                  className={`meter ${overview.validity.status}`}
                  // The same numbers are written out above: the bar is a visual aid only.
                  aria-hidden="true"
                >
                  <span
                    style={{
                      width: `${Math.min(100, (overview.validity.countedAbsentMinutes / overview.validity.allowedAbsentMinutes) * 100)}%`,
                    }}
                  />
                </div>
              ) : null}
              <p className="muted">{VALIDITY_TEXT[overview.validity.status]}</p>
              <table className="ledger">
                <tbody>
                  {overview.attendance.map((a) => (
                    <tr key={a.id} className={a.cancellation ? 'muted' : undefined}>
                      <td>{formatDate(a.date)}</td>
                      <td>
                        {ATTENDANCE_LABELS[a.kind]}
                        {a.minutes ? `, ${formatMinutes(a.minutes)}` : ''}
                      </td>
                      <td>
                        {a.justified ? (
                          <span className="tag done">Giustificata</span>
                        ) : (
                          <span className="tag open">Da giustificare</span>
                        )}
                      </td>
                      <td>
                        {isGuardian && !a.justified && !a.cancellation ? (
                          <form className="row" onSubmit={(e) => justify(e, a.id)}>
                            <label className="row" style={{ fontWeight: 400 }}>
                              <span className="muted">Motivo</span>
                              <input name="reason" required minLength={3} />
                            </label>
                            <button type="submit">Giustifica</button>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="section" aria-labelledby="notes-title">
              <h2 id="notes-title" className="section-head">
                Note
              </h2>
              {overview.notes.length === 0 ? <p className="muted">Nessuna nota.</p> : null}
              {overview.notes.map((n) => (
                <p key={n.id} className={`note${n.kind === 'disciplinary' ? ' disciplinary' : ''}`}>
                  {formatDate(n.date)}: {n.text}
                </p>
              ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
