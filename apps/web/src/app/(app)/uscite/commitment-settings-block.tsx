'use client';

import { type TripSettings, TripSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Channel = NonNullable<TripSettings['companionCommitment']>;

const CHANNELS: readonly { value: Channel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e sul foglio',
    hint: 'Vale l’una o l’altra: il foglio firmato lo registra la segreteria.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'L’accompagnatore assume l’obbligo con un tocco nel registro.',
  },
  {
    value: 'paper',
    label: 'Solo sul foglio',
    hint: 'L’accompagnatore firma il foglio; la segreteria lo registra.',
  },
];

/**
 * The duty of supervision of the companions (HYB-2, C.M. 291/1992): the school decides where they
 * take it on, and whether the presidenza approves a trip only once the companions needed have.
 * Starts with both forms and the approval waiting. The other trip rules stay as they are.
 */
export function CommitmentSettingsBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/trip-settings', { schema: TripSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<TripSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) &&
    choice !== null &&
    (choice.companionCommitment !== data?.companionCommitment ||
      choice.approvalNeedsCommitment !== data?.approvalNeedsCommitment);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/trip-settings', { method: 'POST', body: choice }),
      'Scelte salvate',
    );
    if (ok) {
      void reload();
      onChanged();
    }
  }

  return (
    <Block
      title="Obbligo di vigilanza degli accompagnatori"
      hint="Registro, foglio firmato o tutti e due: sceglie la scuola"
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
        <div className="form" style={{ marginTop: 12 }}>
          <SelectField
            label="Dove gli accompagnatori assumono l’obbligo"
            disabled={!edit}
            value={choice.companionCommitment ?? 'both'}
            onChange={(value) => setChoice({ ...choice, companionCommitment: value })}
            options={CHANNELS.map((c) => ({ value: c.value, label: c.label, hint: c.hint }))}
          />
          <Checkbox
            disabled={!edit}
            checked={choice.approvalNeedsCommitment ?? true}
            onChange={(value) => setChoice({ ...choice, approvalNeedsCommitment: value })}
          >
            L’uscita si approva solo quando gli accompagnatori richiesti hanno assunto l’obbligo
          </Checkbox>
        </div>
      )}
    </Block>
  );
}
