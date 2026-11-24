'use client';

import { CheckCircleIcon, NotebookIcon, ShieldWarningIcon } from '@phosphor-icons/react';
import type { ExitClearance, ExitClearanceStudent } from '@registro/contracts';
import { useState } from 'react';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote } from '@/components/ui';
import { clockOf, EXIT_CLEARANCE_LABELS } from '@/lib/format';

/** How a student's clearance was given, in words (never by colour alone). */
export function clearanceText(row: ExitClearanceStudent, personName: (id: string) => string) {
  const label = EXIT_CLEARANCE_LABELS[row.reason] ?? row.reason;
  if (row.reason === 'family_visto' && row.vistoAt)
    return `${label}: ${row.guardianName ?? 'un genitore'} alle ${clockOf(row.vistoAt)}`;
  if (row.reason === 'family_visto_on_paper' && row.paperVisto)
    return `${label}: registrato da ${personName(row.paperVisto.recordedBy)} alle ${clockOf(row.paperVisto.recordedAt)}`;
  return label;
}

/**
 * The class leaves early today (SUB-10): who may leave with it and who stays at school,
 * supervised, because the family's visto is missing. A minor leaves only with the visto of a
 * guardian, in the register or on the diary («Visto sul diario», where the school takes paper).
 * Shown only on a day with an early exit of the class. The rule is the API's: this only shows it.
 */
export function ClassExitClearance({
  clearance,
  error,
  reload,
  onChanged,
}: {
  clearance: ExitClearance | null;
  error: string | null;
  reload: () => void;
  onChanged: () => void;
}) {
  const { call, personName } = useSession();
  const toast = useToast();
  const [cancelling, setCancelling] = useState<ExitClearanceStudent | null>(null);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!clearance?.classEventId) return null;
  const eventId = clearance.classEventId;
  const leave = clearance.students.filter((r) => r.status === 'may_leave');
  const stay = clearance.students.filter((r) => r.status !== 'may_leave');
  const paper = clearance.vistoChannel !== 'register';
  const name = (r: ExitClearanceStudent) => `${r.familyName} ${r.givenName}`;

  async function done(action: () => Promise<unknown>, message: string, what: string) {
    if (await toast.run(action, message, { what })) {
      setCancelling(null);
      reload();
      onChanged();
    }
  }

  const title = clearance.leavesAt
    ? `Uscita anticipata alle ${clearance.leavesAt}`
    : clearance.leavesAfterSlot
      ? `Uscita anticipata dopo la ${clearance.leavesAfterSlot}ª ora`
      : 'Uscita anticipata';

  return (
    <Block
      title={title}
      hint={
        clearance.requireVisto
          ? 'I minorenni escono solo con il visto della famiglia'
          : 'La scuola non chiede il visto: escono tutti'
      }
    >
      {stay.length > 0 ? (
        <>
          <h3 className="label" style={{ marginTop: 12 }}>
            <ShieldWarningIcon aria-hidden /> Restano a scuola ({stay.length}): manca il visto
          </h3>
          <ul className="plain todo-list">
            {stay.map((r) => (
              <li key={r.studentId} className="todo">
                <div className="what">
                  {name(r)} <span className="tag red">Resta a scuola</span>
                  <small>
                    {clearanceText(r, personName)}. Resta in classe o con un collaboratore,
                    vigilato.
                  </small>
                </div>
                {paper ? (
                  <button
                    type="button"
                    className="btn small line"
                    onClick={() =>
                      void done(
                        () =>
                          call(`/class-events/${eventId}/paper-vistos`, {
                            method: 'POST',
                            body: { studentId: r.studentId },
                          }),
                        'Visto sul diario registrato',
                        `Visto di ${name(r)}`,
                      )
                    }
                  >
                    <NotebookIcon aria-hidden /> Visto sul diario
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <h3 className="label" style={{ marginTop: 12 }}>
        <CheckCircleIcon aria-hidden /> Possono uscire ({leave.length})
      </h3>
      {leave.length === 0 ? (
        <p className="empty">Nessuno per ora: aspetta il visto delle famiglie.</p>
      ) : (
        <ul className="plain todo-list">
          {leave.map((r) => (
            <li key={r.studentId} className="todo">
              <div className="what">
                {name(r)} <span className="tag green">Può uscire</span>
                <small>{clearanceText(r, personName)}</small>
              </div>
              {r.paperVisto ? (
                <button
                  type="button"
                  className="btn small ghost"
                  aria-label={`Annulla il visto sul diario di ${name(r)}`}
                  onClick={() => setCancelling(r)}
                >
                  Annulla
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {clearance.noticeId ? null : (
        <p className="label" style={{ marginTop: 8 }}>
          La scuola non ha avvisato le famiglie dal registro: vale solo il visto sul diario.
        </p>
      )}
      {cancelling ? (
        <CancelDialog
          title="Annulla il visto sul diario"
          confirm="Annulla il visto"
          onClose={() => setCancelling(null)}
          onConfirm={(reason) =>
            done(
              () =>
                call(`/class-events/${eventId}/paper-vistos/${cancelling.studentId}/cancel`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Visto annullato',
              `Visto di ${name(cancelling)}`,
            )
          }
        />
      ) : null}
    </Block>
  );
}
