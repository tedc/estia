'use client';

import {
  type ClassExitClearanceSettings,
  ClassExitClearanceSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { EXIT_VISTO_CHANNEL_CHOICES } from '@/lib/format';

const WITHOUT_VISTO_CHOICES = [
  {
    value: 'refuse',
    label: 'Il registro non la registra',
    hint: 'Il docente non può segnare l’uscita del minorenne senza visto: resta a scuola.',
  },
  {
    value: 'warn',
    label: 'La registra con un avviso',
    hint: 'L’uscita si registra, ma il registro avvisa che manca il visto.',
  },
] as const;

/**
 * Who leaves when the class leaves early (SUB-10): whether minors need a guardian's visto of the
 * notice (yes at the start), where it is taken (register, diary or both), and what the register
 * does with the exit of a minor without it. A late entry changes nothing.
 */
export function ClassExitClearanceBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/class-exit-clearance-settings', { schema: ClassExitClearanceSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<ClassExitClearanceSettings | null>(null);
  useEffect(() => setChoice(data ?? null), [data]);
  const edit = can.presidenza;
  const changed = Boolean(data && choice) && JSON.stringify(data) !== JSON.stringify(choice);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/class-exit-clearance-settings', { method: 'POST', body: choice }),
      'Scelta sulle uscite anticipate salvata',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Uscite anticipate della classe"
      hint="Quando la classe esce prima, chi può uscire"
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
        <Loading rows={3} />
      ) : (
        <>
          <div className="form-row" style={{ marginTop: 12 }}>
            <Checkbox
              disabled={!edit}
              checked={choice.requireVisto}
              onChange={(requireVisto: boolean) => setChoice({ ...choice, requireVisto })}
            >
              I minorenni escono solo con il visto di un genitore
            </Checkbox>
          </div>
          <div className="form-row" style={{ marginTop: 12 }}>
            <SelectField
              label="Dove si prende il visto"
              disabled={!edit || !choice.requireVisto}
              value={choice.vistoChannel}
              onChange={(vistoChannel) => setChoice({ ...choice, vistoChannel })}
              options={EXIT_VISTO_CHANNEL_CHOICES}
            />
            <SelectField
              label="Uscita di un minorenne senza visto"
              disabled={!edit || !choice.requireVisto}
              value={choice.withoutVisto}
              onChange={(withoutVisto) => setChoice({ ...choice, withoutVisto })}
              options={WITHOUT_VISTO_CHOICES}
            />
          </div>
        </>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Senza visto il minorenne resta a scuola, vigilato. I maggiorenni escono. Per un’entrata
        posticipata non cambia nulla.
      </p>
    </Block>
  );
}
