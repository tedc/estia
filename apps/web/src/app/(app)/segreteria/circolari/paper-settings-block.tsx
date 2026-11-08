'use client';

import {
  type ActChannel,
  type CommunicationSettings,
  CommunicationSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const CHANNELS: readonly { value: ActChannel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e sul foglio',
    hint: 'Vale l’una o l’altra: sul foglio firma solo chi non l’ha fatto nel registro.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'Ognuno lo fa con il suo account; il foglio diventa un elenco senza firme.',
  },
  {
    value: 'paper',
    label: 'Solo sul foglio',
    hint: 'Il registro non lo chiede; la segreteria segna chi ha firmato il foglio.',
  },
];

type Choice = { circularAcknowledgement: ActChannel; circularAdhesion: ActChannel };

const STEPS: readonly { key: keyof Choice; label: string }[] = [
  { key: 'circularAcknowledgement', label: 'Presa visione delle circolari' },
  { key: 'circularAdhesion', label: 'Adesioni (sciopero, assemblea)' },
];

/**
 * Circulars between paper and register (HYB-3): the school decides where the presa visione and
 * the adhesions of the circulars are given, in the register, on the sheet that circulates in the
 * staff room or at the front desk, or both. Starts with both. Changed by the presidenza.
 */
export function PaperSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/communication-settings', { schema: CommunicationSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<Choice | null>(null);
  useEffect(
    () =>
      setChoice(
        data
          ? {
              circularAcknowledgement: data.circularAcknowledgement ?? 'both',
              circularAdhesion: data.circularAdhesion ?? 'both',
            }
          : null,
      ),
    [data],
  );
  const edit = can.presidenza;
  const changed =
    data !== null &&
    choice !== null &&
    STEPS.some(({ key }) => choice[key] !== (data[key] ?? 'both'));

  async function save(settings: CommunicationSettings, next: Choice) {
    const ok = await toast.run(
      () =>
        call('/school/communication-settings', { method: 'POST', body: { ...settings, ...next } }),
      'Scelte salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Carta o registro"
      hint="Dove si prende visione e si dichiara l’adesione: sceglie la scuola"
      action={
        edit && changed && data && choice ? (
          <button
            type="button"
            className="btn small accent"
            onClick={() => void save(data, choice)}
          >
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
              onChange={(value) => setChoice({ ...choice, [key]: value as ActChannel })}
              options={CHANNELS.map((c) => ({ value: c.value, label: c.label, hint: c.hint }))}
            />
          ))}
        </div>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Vale per le circolari numerate; le comunicazioni dei docenti alle famiglie restano nel
        registro. {edit ? '' : 'Le cambia la presidenza.'}
      </p>
    </Block>
  );
}
