'use client';

import { type StudentOverview, StudentOverviewSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { Toast, type ToastState } from '@/components/toast';
import { useSession } from '@/components/use-session';
import { ApiRequestError, api } from '@/lib/api';
import { ATTENDANCE_LABELS, formatDate, formatMinutes, GRADE_KIND_LABELS } from '@/lib/format';

const VALIDITY_TEXT = {
  ok: 'Nei limiti per la validità dell’anno',
  at_risk: 'Vicino al limite: parlane con il coordinatore',
  over_limit: 'Oltre il limite: anno a rischio, salvo deroghe',
  unknown: 'Monte ore della classe non ancora indicato',
} as const;
const twoDecimals = (n: number) =>
  n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function StudentPage() {
  const { id: studentId } = useParams<{ id: string }>();
  const { me, schoolId, error } = useSession({ needsSchool: true });
  const [overview, setOverview] = useState<StudentOverview | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const isGuardian =
    me?.schools.find((s) => s.schoolId === schoolId)?.effectiveRoles.includes('guardian') ?? false;

  const load = useCallback(async () => {
    if (!schoolId) return;
    setOverview(
      await api(`/students/${studentId}/overview`, { schoolId, schema: StudentOverviewSchema }),
    );
  }, [schoolId, studentId]);

  useEffect(() => {
    load().catch((e: Error) => setToast({ kind: 'error', text: e.message }));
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
      setToast({ kind: 'ok', text: 'Giustificazione inviata' });
      await load();
    } catch (e) {
      setToast({
        kind: 'error',
        text: e instanceof ApiRequestError ? e.message : 'Invio non riuscito.',
      });
    }
  }

  if (error)
    return (
      <main className="page">
        <p className="message error">{error}</p>
      </main>
    );
  if (!me || !overview)
    return (
      <main className="page">
        <p className="muted">Caricamento…</p>
      </main>
    );

  const v = overview.validity;
  const share = v.allowedAbsentMinutes
    ? Math.min(100, (v.countedAbsentMinutes / v.allowedAbsentMinutes) * 100)
    : 0;
  const subjectName = (id: string) =>
    overview.averages.find((a) => a.subjectId === id)?.subjectName ?? 'Materia';
  const toJustify = overview.attendance.filter((a) => !a.justified && !a.cancellation).length;

  return (
    <AppShell me={me} schoolId={schoolId}>
      <main>
        <h1 className="title">
          {overview.student.givenName} {overview.student.familyName}
        </h1>

        <div className="kpis">
          {overview.averages.map((a) => (
            <div key={a.subjectId} className="kpi">
              <div className="label">{a.subjectName}</div>
              <div className={`value${a.average !== null && a.average < 6 ? ' low' : ''}`}>
                {a.average === null ? '—' : twoDecimals(a.average)}
              </div>
              <div className="label">{a.gradeCount === 1 ? '1 voto' : `${a.gradeCount} voti`}</div>
            </div>
          ))}
          <div className="kpi">
            <div className="label">Assenze</div>
            <div className="value">{formatMinutes(v.countedAbsentMinutes)}</div>
            {v.allowedAbsentMinutes ? (
              <>
                <div className={`meter ${v.status}`} aria-hidden="true">
                  <span style={{ width: `${share}%` }} />
                </div>
                <div className="label">su {formatMinutes(v.allowedAbsentMinutes)} consentite</div>
              </>
            ) : null}
          </div>
        </div>
        <p className="muted" style={{ marginTop: 14 }}>
          {VALIDITY_TEXT[v.status]}.
        </p>

        <section className="block" aria-labelledby="grades-title">
          <div className="block-head">
            <h2 id="grades-title">Voti</h2>
            <span className="muted">{overview.grades.length} in totale</span>
          </div>
          {overview.grades.length === 0 ? (
            <p className="muted" style={{ marginTop: 12 }}>
              Ancora nessun voto.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Giorno</th>
                    <th scope="col">Materia</th>
                    <th scope="col">Prova</th>
                    <th scope="col" className="num">
                      Voto
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {overview.grades.map((g) => (
                    <tr key={g.id}>
                      <td>{formatDate(g.date)}</td>
                      <td>{subjectName(g.subjectId)}</td>
                      <td className="muted">
                        {GRADE_KIND_LABELS[g.kind]}
                        {g.cancellation ? `, annullato: ${g.cancellation.reason}` : ''}
                      </td>
                      <td className="num">
                        <span
                          className={`grade${g.cancellation ? ' void' : g.value < 6 ? ' low' : ''}`}
                        >
                          {g.written}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="block" aria-labelledby="attendance-title">
          <div className="block-head">
            <h2 id="attendance-title">Assenze e ritardi</h2>
            <span className="muted">
              {toJustify === 0 ? 'Tutto giustificato' : `${toJustify} da giustificare`}
            </span>
          </div>
          {overview.attendance.length === 0 ? (
            <p className="muted" style={{ marginTop: 12 }}>
              Nessuna assenza.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {overview.attendance.map((a) => (
                    <tr key={a.id} className={a.cancellation ? 'muted' : undefined}>
                      <td style={{ width: '1%', whiteSpace: 'nowrap' }}>{formatDate(a.date)}</td>
                      <td>
                        {ATTENDANCE_LABELS[a.kind]}
                        {a.minutes ? `, ${formatMinutes(a.minutes)}` : ''}
                      </td>
                      <td className="num">
                        {isGuardian && !a.justified && !a.cancellation ? (
                          <form className="grades" onSubmit={(e) => justify(e, a.id)}>
                            <input
                              name="reason"
                              required
                              minLength={3}
                              placeholder="Motivo"
                              aria-label="Motivo dell’assenza"
                            />
                            <button type="submit">Giustifica</button>
                          </form>
                        ) : a.justified ? (
                          <span className="tag done">Giustificata</span>
                        ) : (
                          <span className="tag open">Da giustificare</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="block" aria-labelledby="notes-title">
          <div className="block-head">
            <h2 id="notes-title">Note</h2>
          </div>
          {overview.notes.length === 0 ? (
            <p className="muted" style={{ marginTop: 12 }}>
              Nessuna nota.
            </p>
          ) : null}
          {overview.notes.map((n) => (
            <div key={n.id} className={`note${n.kind === 'disciplinary' ? ' disciplinary' : ''}`}>
              <p>{n.text}</p>
              <p className="muted">
                {formatDate(n.date)}, {n.kind === 'disciplinary' ? 'disciplinare' : 'didattica'}
              </p>
            </div>
          ))}
        </section>
      </main>
      <Toast toast={toast} onDone={() => setToast(null)} />
    </AppShell>
  );
}
