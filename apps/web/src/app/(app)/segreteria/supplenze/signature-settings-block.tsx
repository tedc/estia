'use client';

import {
  type SubstitutionSignatureSettings,
  SubstitutionSignatureSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Channel = SubstitutionSignatureSettings['acknowledgement'];

const CHANNELS: readonly { value: Channel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e sul foglio',
    hint: 'Vale l’una o l’altra: sul foglio firma solo chi non l’ha fatto nel registro.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'Il docente lo fa nel registro; la carta non serve.',
  },
  {
    value: 'paper',
    label: 'Solo sul foglio',
    hint: 'Il registro non lo chiede al docente; la segreteria segna «firmato sul foglio».',
  },
];

const STEPS: readonly { key: keyof SubstitutionSignatureSettings; label: string }[] = [
  { key: 'acknowledgement', label: 'Presa visione della supplenza' },
  { key: 'lessonSignature', label: 'Firma dell’ora' },
];

/**
 * Supplenze between paper and register (SUB-7): the school decides, for the notice and for the
 * signature of the hour, whether they are taken in the register, on the sheet at the front desk,
 * or both. Starts with both.
 */
export function SignatureSettingsBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/substitution-signature-settings', {
        schema: SubstitutionSignatureSettingsSchema,
      }),
    [call],
  );
  const [choice, setChoice] = useState<SubstitutionSignatureSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) && choice !== null && STEPS.some(({ key }) => choice[key] !== data?.[key]);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/substitution-signature-settings', { method: 'POST', body: choice }),
      'Scelte salvate',
    );
    if (ok) {
      void reload();
      onChanged();
    }
  }

  return (
    <Block
      title="Firme delle supplenze"
      hint="Registro, foglio firme o tutti e due: sceglie la scuola"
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
          {STEPS.map(({ key, label }) => (
            <SelectField
              key={key}
              label={label}
              disabled={!edit}
              value={choice[key]}
              onChange={(value) => setChoice({ ...choice, [key]: value })}
              options={CHANNELS.map((c) => ({ value: c.value, label: c.label, hint: c.hint }))}
            />
          ))}
        </div>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Se la scuola usa solo il registro, il foglio stampato diventa un elenco per la portineria,
        senza la colonna della firma.
      </p>
    </Block>
  );
}
