'use client';

import { ScrutinyDebtSchema, StudentSupportSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Dialog, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, hours, SUPPORT_KIND_LABELS, SUPPORT_OUTCOME_LABELS } from '@/lib/format';

type Debt = z.infer<typeof ScrutinyDebtSchema>;

/**
 * The recovery courses, help desks and enrichment the student attends, with presence and outcome;
 * the debts of the final scrutinio, where the family declares it will not use the school's
 * recovery course (O.M. 92/2007, art. 7) and may withdraw the declaration.
 */
export default function FamilySupportPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call, me } = useSession();
  const toast = useToast();
  const [declaring, setDeclaring] = useState<Debt | null>(null);
  const [withdrawing, setWithdrawing] = useState<Debt | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [courses, debts] = await Promise.all([
      call(`/students/${sid}/support-courses`, { schema: z.array(StudentSupportSchema) }),
      call(`/students/${sid}/debts`, { schema: z.array(ScrutinyDebtSchema) }).catch(() => []),
    ]);
    return { courses, debts };
  }, [call, sid]);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const open = data.debts.filter((d) => !d.recovery);
  return (
    <>
      <h1 className="title">Corsi e sportelli</h1>
      {data.courses.length === 0 ? (
        <Empty title="Nessun corso.">
          I corsi di recupero, gli sportelli e il potenziamento compaiono qui dopo l’iscrizione.
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }}>
          {data.courses.map((c) => (
            <li key={c.enrollmentId} className="todo">
              <div className="what">
                {c.title}
                <small>
                  {SUPPORT_KIND_LABELS[c.kind]}, dal {formatDate(c.startsOn)} al{' '}
                  {formatDate(c.endsOn)}. Presente a {c.attendance.attended} incontri su{' '}
                  {c.attendance.sessions} ({hours(c.attendance.attendedMinutes)})
                  {c.outcomeNote ? `. ${c.outcomeNote}` : ''}
                </small>
              </div>
              {c.outcome ? (
                <span
                  className={`tag ${c.outcome === 'recovered' ? 'green' : c.outcome === 'not_recovered' ? 'red' : 'amber'}`}
                >
                  {SUPPORT_OUTCOME_LABELS[c.outcome]}
                </span>
              ) : (
                <span className="tag">In corso</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {open.length > 0 ? (
        <>
          <h2 style={{ fontSize: 18, fontWeight: 600, marginTop: 24 }}>Carenze da recuperare</h2>
          <p className="label">
            La scuola organizza i corsi di recupero. Se non vi avvalete del corso, dichiaratelo qui:
            la prova di verifica si sostiene comunque.
          </p>
          <ul className="plain todo-list" style={{ marginTop: 8 }}>
            {open.map((d) => (
              <li key={d.id} className="todo">
                <div className="what">
                  {d.subjectName} ({d.grade})
                  <small>
                    {d.optOut
                      ? `Dichiarato il ${formatDate(d.optOut.declaredOn)}: non vi avvalete del corso di recupero`
                      : (d.note ?? 'Da recuperare prima del nuovo anno')}
                  </small>
                </div>
                {d.optOut ? (
                  <>
                    <span className="tag ink">Non si avvale del corso</span>
                    {d.optOut.declaredBy === me.user.id ? (
                      <button
                        type="button"
                        className="btn small ghost"
                        onClick={() => setWithdrawing(d)}
                      >
                        Ritira
                      </button>
                    ) : (
                      <small className="label">
                        {d.optOut.declarer === 'office'
                          ? 'Registrata dalla segreteria'
                          : 'La ritira chi l’ha presentata, o la segreteria'}
                      </small>
                    )}
                  </>
                ) : (
                  <button type="button" className="btn small line" onClick={() => setDeclaring(d)}>
                    Non ci avvarremo del corso
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {declaring ? (
        <Dialog
          title={`Non avvalersi del corso di ${declaring.subjectName}`}
          onClose={() => setDeclaring(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await toast.run(
                () => call(`/scrutiny-debts/${declaring.id}/opt-out`, { method: 'POST', body: {} }),
                'Dichiarazione presentata',
              );
              if (ok) {
                setDeclaring(null);
                void reload();
              }
            }}
          >
            <p>
              Dichiarate di non avvalervi del corso di recupero che la scuola organizza per questa
              carenza. Lo studente sostiene comunque la prova di verifica. La dichiarazione porta la
              data di oggi e si può ritirare.
            </p>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Presenta la dichiarazione
            </button>
          </form>
        </Dialog>
      ) : null}
      {withdrawing?.optOut ? (
        <CancelDialog
          title="Ritira la dichiarazione"
          hint="La dichiarazione resta nel registro, ritirata, con il motivo."
          confirm="Ritira la dichiarazione"
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            const id = withdrawing.optOut?.id;
            const ok = await toast.run(
              () => call(`/recovery-opt-outs/${id}/cancel`, { method: 'POST', body: { reason } }),
              'Dichiarazione ritirata',
            );
            if (ok) {
              setWithdrawing(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
