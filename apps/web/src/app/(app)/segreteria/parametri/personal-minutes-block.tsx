'use client';

import { ANNUAL_MINUTES_REASONS, PersonalMinutesSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ANNUAL_MINUTES_REASON_LABELS } from '@/lib/format';

/**
 * A student's own monte ore (TT-2): the reasons the school admits and whether the act that decided
 * it must be named. The monte ore itself is set by the office in the student's card.
 */
export function PersonalMinutesBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/personal-minutes-settings', { schema: PersonalMinutesSettingsSchema }),
    [call],
  );
  const [reasons, setReasons] = useState<string[]>([]);
  const [reference, setReference] = useState(true);
  useEffect(() => {
    if (!data) return;
    setReasons([...data.reasons]);
    setReference(data.referenceRequired);
  }, [data]);
  const edit = can.presidenza;

  return (
    <Block
      title="Monte ore personale degli studenti"
      hint="Per quali motivi la segreteria può ridurre il monte ore di uno studente"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const body = {
              reasons: ANNUAL_MINUTES_REASONS.filter((r) => reasons.includes(r)),
              referenceRequired: reference,
            };
            void (async () => {
              if (
                await toast.run(
                  () => call('/school/personal-minutes-settings', { method: 'POST', body }),
                  'Scelta salvata',
                )
              )
                void reload();
            })();
          }}
        >
          <fieldset className="field" disabled={!edit}>
            <legend className="label">Motivi ammessi</legend>
            {ANNUAL_MINUTES_REASONS.map((reason) => (
              <Checkbox
                key={reason}
                checked={reasons.includes(reason)}
                onChange={(on) =>
                  setReasons(on ? [...reasons, reason] : reasons.filter((r) => r !== reason))
                }
                disabled={!edit}
              >
                {ANNUAL_MINUTES_REASON_LABELS[reason] ?? reason}
              </Checkbox>
            ))}
            <p className="label">
              Nessuno: vale per tutti il monte ore della classe. Quali esoneri riducono il monte ore
              per legge va verificato con la normativa e con il collegio dei docenti.
            </p>
          </fieldset>
          <Checkbox checked={reference} onChange={setReference} disabled={!edit}>
            Va indicato l’atto che lo decide (delibera, PEI, PDP)
          </Checkbox>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
