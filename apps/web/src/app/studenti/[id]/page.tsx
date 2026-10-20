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

const VALIDITY_TEXT = {
  ok: 'Nei limiti',
  at_risk: 'Attenzione: vicino al limite',
  over_limit: 'Oltre il limite di assenze',
  unknown: 'Monte ore non impostato',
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
          <Link href="/scuola">← Indietro</Link>
        </p>
        <Message kind={message?.kind ?? 'ok'} text={message?.text ?? null} />
        {!overview ? (
          <p className="muted">Caricamento…</p>
        ) : (
          <>
            <h1>
              {overview.student.givenName} {overview.student.familyName}
            </h1>

            <h2>Medie</h2>
            {overview.averages.length === 0 ? <p className="muted">Nessun voto.</p> : null}
            <div className="table-wrap">
              <table>
                <tbody>
                  {overview.averages.map((a) => (
                    <tr key={a.subjectId}>
                      <th scope="row">{a.subjectName}</th>
                      <td>{a.average?.toLocaleString('it-IT') ?? '—'}</td>
                      <td className="muted">{a.gradeCount} voti</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2>Voti</h2>
            <ul>
              {overview.grades.map((g) => (
                <li key={g.id} className={g.cancellation ? 'cancelled' : undefined}>
                  {formatDate(g.date)} ·{' '}
                  {overview.averages.find((a) => a.subjectId === g.subjectId)?.subjectName ??
                    'Materia'}{' '}
                  · {GRADE_KIND_LABELS[g.kind]}: <strong>{g.written}</strong>
                  {g.cancellation ? ` (annullato: ${g.cancellation.reason})` : ''}
                </li>
              ))}
            </ul>

            <h2>Presenze</h2>
            <p>
              Validità dell’anno:{' '}
              <span className={`badge status-${overview.validity.status}`}>
                {VALIDITY_TEXT[overview.validity.status]}
              </span>{' '}
              <span className="muted">
                assenze conteggiate {formatMinutes(overview.validity.countedAbsentMinutes)}
                {overview.validity.allowedAbsentMinutes !== null
                  ? ` su ${formatMinutes(overview.validity.allowedAbsentMinutes)} consentite`
                  : ''}
              </span>
            </p>
            <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
              {overview.attendance.map((a) => (
                <li key={a.id} className="card">
                  <span className={a.cancellation ? 'cancelled' : undefined}>
                    {formatDate(a.date)} · {ATTENDANCE_LABELS[a.kind]}
                    {a.minutes ? ` (${formatMinutes(a.minutes)})` : ''} ·{' '}
                    {a.justified ? 'giustificata' : 'da giustificare'}
                  </span>
                  {isGuardian && !a.justified && !a.cancellation ? (
                    <form
                      className="row"
                      onSubmit={(e) => justify(e, a.id)}
                      style={{ marginTop: 8 }}
                    >
                      <label style={{ flex: 1 }}>
                        Motivo
                        <input name="reason" required minLength={3} />
                      </label>
                      <button type="submit">Giustifica</button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>

            <h2>Note</h2>
            {overview.notes.length === 0 ? <p className="muted">Nessuna nota.</p> : null}
            <ul>
              {overview.notes.map((n) => (
                <li key={n.id} className={n.cancellation ? 'cancelled' : undefined}>
                  {formatDate(n.date)} · {n.kind === 'disciplinary' ? 'Disciplinare' : 'Didattica'}:{' '}
                  {n.text}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}
