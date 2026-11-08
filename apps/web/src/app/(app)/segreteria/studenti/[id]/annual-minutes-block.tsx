'use client';

import { ClockCountdownIcon } from '@phosphor-icons/react';
import { PersonalMinutesSettingsSchema, StudentAnnualMinutesSchema } from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { ANNUAL_MINUTES_REASON_LABELS, formatDate, formatHours } from '@/lib/format';

/**
 * A student's own monte ore (TT-2): the administration sets it for the year, with the reason and
 * the act that decided it; the absence limit is computed on it. Never above the class one (the API
 * refuses it). A change is a new entry; a mistaken one is cancelled with a reason.
 */
export function AnnualMinutesBlock({ studentId }: { studentId: string }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { year, years } = useCurrentYear();
  const { data, error, reload } = useLoad(async () => {
    const [entries, settings] = await Promise.all([
      call(`/students/${studentId}/annual-minutes`, {
        schema: z.array(StudentAnnualMinutesSchema),
      }),
      call('/school/personal-minutes-settings', { schema: PersonalMinutesSettingsSchema }),
    ]);
    return { entries, settings };
  }, [call, studentId]);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const yearLabel = (id: string) => years.find((y) => y.id === id)?.label ?? '';

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const reference = String(f.get('reference') ?? '').trim();
    const body = {
      schoolYearId: String(f.get('schoolYearId')),
      annualMinutes: Math.round(Number(f.get('hours')) * 60),
      reason: String(f.get('reason')),
      reference: reference || null,
    };
    const ok = await toast.run(
      () => call(`/students/${studentId}/annual-minutes`, { method: 'POST', body }),
      'Monte ore dello studente registrato',
    );
    if (ok) {
      form.reset();
      void reload();
    }
  }

  return (
    <Block
      title="Monte ore personale"
      hint="Orario ridotto o esonero: il limite delle assenze si calcola su questo"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <>
          {data.entries.length === 0 ? (
            <Empty title="Vale il monte ore della classe">
              Registralo qui se un atto (PEI, PDP, delibera del consiglio di classe) riduce le ore
              dello studente.
            </Empty>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Anno</th>
                    <th scope="col">Monte ore</th>
                    <th scope="col">Motivo e atto</th>
                    <th scope="col">Stato</th>
                    <th scope="col">
                      <span className="sr-only">Azioni</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.map((e) => (
                    <tr key={e.id}>
                      <td className="num">{yearLabel(e.schoolYearId)}</td>
                      <th scope="row" className="num">
                        {formatHours(e.annualMinutes)}
                      </th>
                      <td>
                        {ANNUAL_MINUTES_REASON_LABELS[e.reason] ?? e.reason}
                        {e.reference ? <div className="label">{e.reference}</div> : null}
                        <div className="label">
                          registrato il {formatDate(e.recordedAt.slice(0, 10))}
                        </div>
                      </td>
                      <td>
                        {e.cancellation ? (
                          <span className="tag ink">Annullato: {e.cancellation.reason}</span>
                        ) : e.inForce ? (
                          <span className="tag green">In vigore</span>
                        ) : (
                          <span className="tag">Sostituito</span>
                        )}
                      </td>
                      <td>
                        {!e.cancellation && can.office ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => setCancelling(e.id)}
                          >
                            Annulla
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
          {can.office && year ? (
            <form
              className="form"
              style={{ marginTop: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                void save(e.currentTarget);
              }}
            >
              <div className="form-row">
                <SelectField
                  label="Anno scolastico"
                  name="schoolYearId"
                  defaultValue={year.id}
                  options={years.map((y) => [y.id, y.label] as const)}
                />
                <label className="field">
                  Monte ore dell’anno, in ore
                  <input type="number" name="hours" min={0.5} max={2000} step={0.5} required />
                </label>
              </div>
              {data.settings.reasons.length === 0 ? (
                <p className="callout">
                  La scuola non ammette ancora alcun motivo: la presidenza li sceglie in «Parametri
                  della scuola».
                </p>
              ) : (
                <SelectField
                  label="Motivo"
                  name="reason"
                  required
                  defaultValue={data.settings.reasons[0]}
                  options={data.settings.reasons.map(
                    (r) => [r, ANNUAL_MINUTES_REASON_LABELS[r] ?? r] as const,
                  )}
                />
              )}
              <label className="field">
                Atto che lo ha deciso{data.settings.referenceRequired ? '' : ' (facoltativo)'}
                <input
                  name="reference"
                  maxLength={300}
                  required={data.settings.referenceRequired}
                  placeholder="Delibera del consiglio di classe n. 3 del 10/10/2026"
                />
              </label>
              <p className="label">
                Non può superare il monte ore della classe. Per cambiarlo registrane uno nuovo:
                quello di prima resta nello storico.
              </p>
              <button
                type="submit"
                className="btn small"
                style={{ width: 'fit-content' }}
                disabled={data.settings.reasons.length === 0}
              >
                <ClockCountdownIcon aria-hidden="true" /> Registra il monte ore
              </button>
            </form>
          ) : null}
        </>
      )}
      {cancelling ? (
        <CancelDialog
          title="Annulla il monte ore personale"
          hint="Torna a valere quello registrato prima, o quello della classe."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/students/${studentId}/annual-minutes/${cancelling}/cancel`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Monte ore annullato',
            );
            if (ok) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </Block>
  );
}
