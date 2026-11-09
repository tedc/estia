'use client';

import { ReportCardSchema } from '@registro/contracts';
import { formatAverage, formatDate, formatInstant, hours, OUTCOME_LABELS } from '@/lib/format';
import { useSession } from './session';
import { Dialog, ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

/**
 * The pagella of a closed scrutinio, as the family reads it: grades, behaviour, absences, and
 * for the final one outcome, credit and debts. Printable (the PDF is SCR-4).
 */
export function ReportCardView({
  scrutinyId,
  studentId,
}: {
  scrutinyId: string;
  studentId: string;
}) {
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    () => call(`/scrutinies/${scrutinyId}/report-cards/${studentId}`, { schema: ReportCardSchema }),
    [call, scrutinyId, studentId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const r = data;
  // Hours of absence per subject (REG-9): only when the school shows them in the pagella.
  const perSubject = r.subjects.some((s) => typeof s.absentMinutes === 'number');
  return (
    <article className="doc" style={{ fontFamily: 'inherit', whiteSpace: 'normal', maxWidth: 720 }}>
      <p className="label">
        {r.school.name}, codice {r.school.ministryCode}. Anno scolastico {r.schoolYear}
      </p>
      <h2 style={{ fontSize: 20, fontWeight: 600, marginTop: 6 }}>
        Pagella del {r.period.name.toLowerCase()}: {r.student.givenName} {r.student.familyName}
      </h2>
      <p className="label">
        {r.className}, nato il {formatDate(r.student.birthDate)}. Scrutinio chiuso il{' '}
        {formatInstant(r.closedAt)}
      </p>
      <table className="table" style={{ marginTop: 14 }}>
        <thead>
          <tr>
            <th scope="col">Materia</th>
            <th scope="col" className="r">
              Voto
            </th>
            {perSubject ? (
              <th scope="col" className="r">
                Ore di assenza
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {r.subjects.map((s) => (
            <tr key={s.subjectId}>
              <th scope="row">{s.name}</th>
              <td className={`r num${s.grade < 6 ? ' red-text' : ''}`}>
                {s.grade}
                {s.grade < 6 ? <span className="sr-only">, insufficiente</span> : null}
              </td>
              {perSubject ? (
                <td className="r num">
                  {typeof s.absentMinutes === 'number' ? hours(s.absentMinutes) : '–'}
                </td>
              ) : null}
            </tr>
          ))}
          <tr>
            <th scope="row">Comportamento</th>
            <td className="r num">{r.behaviourGrade}</td>
            {perSubject ? <td /> : null}
          </tr>
        </tbody>
      </table>
      <dl className="props">
        <dt>Assenze</dt>
        <dd>{hours(r.absentMinutes)}</dd>
        {r.finalAverage !== null ? (
          <>
            <dt>Media</dt>
            <dd className="num">{formatAverage(r.finalAverage)}</dd>
          </>
        ) : null}
        {r.outcome ? (
          <>
            <dt>Esito</dt>
            <dd>{OUTCOME_LABELS[r.outcome] ?? r.outcome}</dd>
          </>
        ) : null}
        {r.credit !== null ? (
          <>
            <dt>Credito scolastico</dt>
            <dd className="num">{r.credit}</dd>
          </>
        ) : null}
      </dl>
      {r.debts.length > 0 ? (
        <>
          <h3 style={{ fontSize: 16, fontWeight: 600, marginTop: 16 }}>Carenze da recuperare</h3>
          <ul className="plain stack tight" style={{ marginTop: 6 }}>
            {r.debts.map((d) => (
              <li key={d.subjectName}>
                {d.subjectName}: voto {d.grade}
                {d.note ? `. ${d.note}` : ''}
                {d.recoveryGrade !== null ? `. Verifica di recupero: ${d.recoveryGrade}` : ''}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {r.deferred ? (
        <p style={{ marginTop: 12 }}>
          Esito dopo le verifiche di settembre ({formatDate(r.deferred.decidedOn)}):{' '}
          {OUTCOME_LABELS[r.deferred.outcome] ?? r.deferred.outcome}
          {r.deferred.credit !== null ? `, credito ${r.deferred.credit}` : ''}.
        </p>
      ) : null}
    </article>
  );
}

/** The pagella in a dialog, with print. */
export function ReportCardDialog({
  scrutinyId,
  studentId,
  title,
  onClose,
}: {
  scrutinyId: string;
  studentId: string;
  title: string;
  onClose: () => void;
}) {
  return (
    <Dialog title={title} wide onClose={onClose}>
      <ReportCardView scrutinyId={scrutinyId} studentId={studentId} />
      <div className="actions no-print" style={{ marginTop: 12 }}>
        <button type="button" className="btn line" onClick={() => window.print()}>
          Stampa
        </button>
      </div>
    </Dialog>
  );
}
