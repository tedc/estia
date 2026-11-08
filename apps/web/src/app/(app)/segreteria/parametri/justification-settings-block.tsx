'use client';

import { type ActChannel, RegisterSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { JUSTIFICATION_CHANNEL_CHOICES } from '@/lib/format';

/**
 * Where absences are justified (HYB-4): in the register by the family, on the booklet or the
 * printed form recorded by a teacher or the office, or both (the starting value).
 */
export function JustificationSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/register-settings', { schema: RegisterSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<ActChannel | null>(null);
  useEffect(() => setChoice(data ? (data.justificationChannel ?? 'both') : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) && choice !== null && choice !== (data?.justificationChannel ?? 'both');

  async function save() {
    if (!data || !choice) return;
    const body = { topicCorrectionDays: data.topicCorrectionDays, justificationChannel: choice };
    const ok = await toast.run(
      () => call('/school/register-settings', { method: 'POST', body }),
      'Scelta sulle giustificazioni salvata',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Giustificazioni"
      hint="Registro, libretto o tutti e due: sceglie la scuola"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva la scelta
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!choice ? (
        <Loading rows={2} />
      ) : (
        <div className="form-row" style={{ marginTop: 12 }}>
          <SelectField
            label="Dove si giustificano le assenze"
            disabled={!edit}
            value={choice}
            onChange={setChoice}
            options={JUSTIFICATION_CHANNEL_CHOICES}
          />
        </div>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Con il libretto il docente o la segreteria registra chi ha firmato e la data scritta; per
        chi non ha il libretto c’è il modulo da stampare. Le giustificazioni già date restano.
      </p>
    </Block>
  );
}
