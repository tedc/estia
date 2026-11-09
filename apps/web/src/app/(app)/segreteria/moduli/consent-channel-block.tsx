'use client';

import { type ConsentChannelSettings, ConsentChannelSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Channel = ConsentChannelSettings['answer'];

const CHANNELS: readonly { value: Channel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e sul tagliando',
    hint: 'Vale l’una o l’altra: il tagliando lo stampa e lo registra la segreteria.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'Rispondono le famiglie o lo studente maggiorenne dal registro.',
  },
  {
    value: 'paper',
    label: 'Solo sul tagliando',
    hint: 'Il registro non chiede la risposta alle famiglie; la segreteria registra i tagliandi.',
  },
];

/**
 * Forms between paper and register (HYB-2): the school decides whether the families answer in
 * the register, on the printed slip recorded by the office, or both. Starts with both.
 */
export function ConsentChannelBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/consent-channel-settings', { schema: ConsentChannelSettingsSchema }),
    [call],
  );
  const [answer, setAnswer] = useState<Channel | null>(null);
  useEffect(() => setAnswer(data?.answer ?? null), [data]);
  const edit = can.presidenza;
  const changed = Boolean(data) && answer !== null && answer !== data?.answer;

  async function save() {
    if (!answer) return;
    const ok = await toast.run(
      () => call('/school/consent-channel-settings', { method: 'POST', body: { answer } }),
      'Scelta salvata',
    );
    if (ok) {
      void reload();
      onChanged();
    }
  }

  return (
    <Block
      title="Risposte ai moduli"
      hint="Registro, tagliando di carta o tutti e due: sceglie la scuola"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva la scelta
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!answer ? (
        <Loading rows={1} />
      ) : (
        <div className="form-row" style={{ marginTop: 12 }}>
          <SelectField
            label="Dove si risponde ai moduli (anche alle autorizzazioni delle uscite)"
            disabled={!edit}
            value={answer}
            onChange={setAnswer}
            options={CHANNELS.map((c) => ({ value: c.value, label: c.label, hint: c.hint }))}
          />
        </div>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        La risposta sul tagliando conta come quella nel registro, anche per i partecipanti
        autorizzati delle uscite. {edit ? '' : 'La sceglie la presidenza.'}
      </p>
    </Block>
  );
}
