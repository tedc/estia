'use client';

import type { HiringSettings } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block } from '@/components/ui';

/**
 * The school's way of convoking (PERS-9): how many aspirants at once, hours to answer, who is
 * skipped, what the e-mail says about answering. The presidenza changes it; the office reads it.
 */
export function HiringSettingsBlock({
  settings,
  onSaved,
}: {
  settings: HiringSettings;
  onSaved: () => void;
}) {
  const { call, can } = useSession();
  const toast = useToast();
  const [excludeRefusals, setExcludeRefusals] = useState(settings.excludeRefusals);
  const [offerToEmployed, setOfferToEmployed] = useState(settings.offerToEmployed);
  const locked = !can.presidenza;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body: HiringSettings = {
      convokeCount: Number(f.get('convokeCount')),
      responseHours: Number(f.get('responseHours')),
      excludeRefusals,
      offerToEmployed,
      contactNote: String(f.get('contactNote') ?? '').trim(),
    };
    const ok = await toast.run(
      () => call('/school/hiring-settings', { method: 'POST', body }),
      'Regole salvate',
    );
    if (ok) onSaved();
  }

  return (
    <Block title="Regole della scuola" hint="Valgono per le prossime convocazioni">
      <form className="form" style={{ marginTop: 12 }} onSubmit={save}>
        <div className="form-row">
          <label className="field">
            Aspiranti convocati insieme
            <input
              type="number"
              name="convokeCount"
              min={1}
              max={20}
              defaultValue={settings.convokeCount}
              disabled={locked}
              required
            />
          </label>
          <label className="field">
            Ore per rispondere
            <input
              type="number"
              name="responseHours"
              min={1}
              max={168}
              defaultValue={settings.responseHours}
              disabled={locked}
              required
            />
          </label>
        </div>
        <Checkbox checked={excludeRefusals} onChange={setExcludeRefusals} disabled={locked}>
          Chi ha rinunciato a un posto di una graduatoria non è riconvocato da quella graduatoria
          nello stesso anno
        </Checkbox>
        <Checkbox checked={offerToEmployed} onChange={setOfferToEmployed} disabled={locked}>
          Convoca anche chi ha già un posto della scuola negli stessi giorni (completamento)
        </Checkbox>
        <label className="field">
          Come rispondere, nell’email
          <textarea
            name="contactNote"
            maxLength={500}
            defaultValue={settings.contactNote}
            disabled={locked}
            placeholder="Rispondere a questa email o alla PEC della scuola, indicando accetto o rinuncio."
            style={{ minHeight: 70 }}
          />
        </label>
        {locked ? (
          <p className="label">Le sceglie la presidenza.</p>
        ) : (
          <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
            Salva
          </button>
        )}
      </form>
    </Block>
  );
}
