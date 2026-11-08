'use client';

import { type CoverOptionsSettings, CoverOptionsSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const OPTIONS: { key: keyof CoverOptionsSettings; label: string; hint: string }[] = [
  {
    key: 'anticipations',
    label: 'Anticipi',
    hint: 'Chi ha l’ultima ora della classe ed è libero adesso la fa ora; la classe esce un’ora prima.',
  },
  {
    key: 'lateEntries',
    label: 'Entrate posticipate',
    hint: 'La prima ora della classe (o quella dopo le ore già posticipate) resta senza supplente.',
  },
  {
    key: 'earlyExits',
    label: 'Uscite anticipate',
    hint: 'L’ultima ora della classe (o quella prima delle ore già anticipate) resta senza supplente.',
  },
  {
    key: 'notifyFamilies',
    label: 'Avvisa le famiglie nel registro',
    hint: 'Appena la presidenza conferma, le famiglie e gli studenti della classe ricevono l’avviso con la presa visione.',
  },
];

/**
 * What else the cover dashboard offers for an hour besides a substitute (SUB-6): the school
 * decides; the register starts with all of them, as the school's own tool did.
 */
export function CoverOptionsBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/cover-options-settings', { schema: CoverOptionsSettingsSchema }),
    [call],
  );
  const [options, setOptions] = useState<CoverOptionsSettings | null>(null);
  useEffect(() => setOptions(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) && options !== null && OPTIONS.some(({ key }) => options[key] !== data?.[key]);

  async function save() {
    if (!options) return;
    const ok = await toast.run(
      () => call('/school/cover-options-settings', { method: 'POST', body: options }),
      'Scelte salvate',
    );
    if (ok) {
      void reload();
      onChanged();
    }
  }

  return (
    <Block
      title="Ore senza supplente"
      hint="Che cosa il cruscotto propone oltre ai docenti liberi"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva le scelte
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!options ? (
        <Loading rows={3} />
      ) : (
        <ul className="plain todo-list">
          {OPTIONS.map(({ key, label, hint }) => (
            <li key={key} className="todo">
              <Checkbox
                checked={options[key]}
                disabled={!edit}
                onChange={(on) => setOptions({ ...options, [key]: on })}
              >
                <span>
                  {label}
                  <small className="label" style={{ display: 'block', fontWeight: 400 }}>
                    {hint}
                  </small>
                </span>
              </Checkbox>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}
