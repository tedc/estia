'use client';

import {
  type PlanSignatureChannelSettings,
  PlanSignatureChannelSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Channel = PlanSignatureChannelSettings['pei'];

const CHANNELS: readonly { value: Channel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e su carta',
    hint: 'Vale l’una o l’altra: su carta firma chi non l’ha fatto nel registro.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'La famiglia firma o prende visione con il proprio account.',
  },
  {
    value: 'paper',
    label: 'Solo su carta',
    hint: 'Il registro non lo chiede alla famiglia; la segreteria registra il foglio firmato.',
  },
];

const KINDS: readonly { key: 'pei' | 'pdp' | 'pfi' | 'pfp'; label: string }[] = [
  { key: 'pei', label: 'PEI' },
  { key: 'pdp', label: 'PDP' },
  { key: 'pfi', label: 'PFI' },
  { key: 'pfp', label: 'PFP' },
];

const QUORUMS: readonly {
  value: PlanSignatureChannelSettings['quorum'];
  label: string;
  hint: string;
}[] = [
  { value: 'any', label: 'Basta una firma', hint: 'Di un genitore (o dello studente).' },
  {
    value: 'all',
    label: 'Servono tutte le firme',
    hint: 'Di chi firma: ogni genitore che può agire per lo studente, e lo studente per il suo PFI o PFP e da maggiorenne.',
  },
];

/**
 * PEI, PDP, PFI and PFP between paper and register (HYB-6): for each kind, the school decides whether
 * the family signs in the register, on the printed version, or both; and when a version counts
 * as signed. Starts with both forms and one signature.
 */
export function PlanSignaturesBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/plan-signature-channel-settings', {
        schema: PlanSignatureChannelSettingsSchema,
      }),
    [call],
  );
  const [choice, setChoice] = useState<PlanSignatureChannelSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) &&
    choice !== null &&
    (['pei', 'pdp', 'pfi', 'pfp', 'quorum'] as const).some((key) => choice[key] !== data?.[key]);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/plan-signature-channel-settings', { method: 'POST', body: choice }),
      'Firme di PEI, PDP, PFI e PFP salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Firme di PEI, PDP, PFI e PFP"
      hint="Registro, carta o tutti e due: sceglie la scuola"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva le scelte
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!choice ? (
        <Loading rows={2} />
      ) : (
        <div className="form-row" style={{ marginTop: 12 }}>
          {KINDS.map(({ key, label }) => (
            <SelectField
              key={key}
              label={label}
              disabled={!edit}
              value={choice[key]}
              onChange={(value) => setChoice({ ...choice, [key]: value })}
              options={CHANNELS.map((c) => ({ value: c.value, label: c.label, hint: c.hint }))}
            />
          ))}
          <SelectField
            label="Quando è firmato"
            disabled={!edit}
            value={choice.quorum}
            onChange={(value) => setChoice({ ...choice, quorum: value })}
            options={QUORUMS.map((q) => ({ value: q.value, label: q.label, hint: q.hint }))}
          />
        </div>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        La firma su carta la registra chi tiene i dati riservati, con la data del foglio; si annulla
        con un motivo. Se la scuola usa solo il registro, la stampa non ha lo spazio per le firme.
      </p>
    </Block>
  );
}
