'use client';

import { type FamilyActSettings, FamilyActSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Channel = FamilyActSettings['pickupDelegation'];
type ChannelKey = 'pickupDelegation' | 'standingPermission' | 'earlyExit';

const CHANNELS: readonly { value: Channel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e su carta',
    hint: 'La famiglia lo fa nel registro, oppure consegna il modulo firmato e la scuola lo registra.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'La famiglia lo fa con il suo accesso; il modulo di carta non si registra.',
  },
  {
    value: 'paper',
    label: 'Solo su carta',
    hint: 'La famiglia stampa e firma il modulo; la scuola lo registra con chi l’ha firmato.',
  },
];

const ACTS: readonly { key: ChannelKey; label: string }[] = [
  { key: 'pickupDelegation', label: 'Deleghe al ritiro' },
  { key: 'standingPermission', label: 'Permessi permanenti (per esempio il trasporto)' },
  { key: 'earlyExit', label: 'Uscite anticipate del giorno' },
];

const DECIDERS: readonly { value: FamilyActSettings['earlyExitDeciders']; label: string }[] = [
  { value: 'class_teachers', label: 'I docenti della classe in quel giorno e la presidenza' },
  { value: 'presidenza', label: 'Solo la presidenza' },
];

/**
 * Three acts of the family between paper and register (HYB-5): the school decides, for each one,
 * whether the family does it in the register, on the paper form, or both; and who accepts an
 * early exit asked by the family. Starts with both and the class teachers.
 */
export function FamilyActsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/family-act-settings', { schema: FamilyActSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<FamilyActSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) &&
    choice !== null &&
    (Object.keys(choice) as (keyof FamilyActSettings)[]).some((k) => choice[k] !== data?.[k]);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/family-act-settings', { method: 'POST', body: choice }),
      'Scelte salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Deleghe, permessi e uscite della famiglia"
      hint="Registro, modulo di carta o tutti e due: sceglie la scuola"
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
        <Loading rows={3} />
      ) : (
        <div className="form" style={{ marginTop: 12 }}>
          <div className="form-row">
            {ACTS.map(({ key, label }) => (
              <SelectField
                key={key}
                label={label}
                disabled={!edit}
                value={choice[key]}
                onChange={(value) => setChoice({ ...choice, [key]: value as Channel })}
                options={CHANNELS.map((c) => ({ value: c.value, label: c.label, hint: c.hint }))}
              />
            ))}
          </div>
          <SelectField
            label="Chi accoglie l’uscita anticipata chiesta dalla famiglia"
            disabled={!edit}
            value={choice.earlyExitDeciders}
            onChange={(value) =>
              setChoice({
                ...choice,
                earlyExitDeciders: value as FamilyActSettings['earlyExitDeciders'],
              })
            }
            options={DECIDERS.map((d) => ({ value: d.value, label: d.label }))}
          />
        </div>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Quello che è già stato fatto resta valido se la scuola cambia scelta. Il modulo di carta
        firmato si registra nella scheda dello studente, con il genitore che l’ha firmato.
      </p>
    </Block>
  );
}
