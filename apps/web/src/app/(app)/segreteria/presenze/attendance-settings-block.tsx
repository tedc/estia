'use client';

import {
  CALENDAR_CLOSURE_KINDS,
  type StaffAttendanceSettings,
  StaffAttendanceSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CLOSURE_KIND_LABELS } from '@/lib/format';

const RECORDINGS: readonly {
  value: StaffAttendanceSettings['recording'];
  label: string;
  hint: string;
}[] = [
  {
    value: 'both',
    label: 'Foglio firme e rilevatore',
    hint: 'Vale l’uno o l’altro: la segreteria trascrive il foglio di chi non ha il badge.',
  },
  {
    value: 'paper',
    label: 'Solo il foglio firme',
    hint: 'La segreteria trascrive entrate e uscite dal foglio; i file del rilevatore non si caricano.',
  },
  {
    value: 'digital',
    label: 'Solo le timbrature del rilevatore',
    hint: 'Il file o l’API del rilevatore; il foglio non si trascrive. Le correzioni a mano restano.',
  },
];

const NUMBERS: readonly {
  key: 'toleranceMinutes' | 'overtimeMinimumMinutes' | 'overtimeBlockMinutes';
  label: string;
  min: number;
  max: number;
}[] = [
  { key: 'toleranceMinutes', label: 'Franchigia sulle ore mancanti (minuti)', min: 0, max: 120 },
  { key: 'overtimeMinimumMinutes', label: 'Straordinario da (minuti)', min: 0, max: 240 },
  { key: 'overtimeBlockMinutes', label: 'Straordinario a blocchi di (minuti)', min: 1, max: 60 },
];

/**
 * Presenze del personale (PERS-13): the school chooses paper, reader or both, and how a day turns
 * into minutes owed or overtime (contrattazione integrativa). The presidenza and the DSGA change it.
 */
export function AttendanceSettingsBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/staff-attendance-settings', { schema: StaffAttendanceSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<StaffAttendanceSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza || can.roles.includes('dsga');
  const changed = Boolean(data) && JSON.stringify(choice) !== JSON.stringify(data);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/staff-attendance-settings', { method: 'POST', body: choice }),
      'Scelte sulle presenze salvate',
    );
    if (ok) {
      void reload();
      onChanged();
    }
  }

  return (
    <Block
      title="Regole delle presenze"
      hint="Le sceglie la scuola, di solito nella contrattazione integrativa"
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
          <SelectField
            label="Come si registrano le presenze"
            disabled={!edit}
            value={choice.recording}
            onChange={(recording) => setChoice({ ...choice, recording })}
            options={RECORDINGS.map((r) => ({ value: r.value, label: r.label, hint: r.hint }))}
          />
          <div className="form-row">
            {NUMBERS.map((n) => (
              <label key={n.key} className="field">
                {n.label}
                <input
                  type="number"
                  min={n.min}
                  max={n.max}
                  step={1}
                  disabled={!edit}
                  value={choice[n.key]}
                  onChange={(e) => setChoice({ ...choice, [n.key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <fieldset className="field">
            <legend>Chiusure della scuola che sono giorno libero per il personale</legend>
            {CALENDAR_CLOSURE_KINDS.map((kind) => (
              <Checkbox
                key={kind}
                disabled={!edit}
                checked={choice.offClosureKinds.includes(kind)}
                onChange={(on) =>
                  setChoice({
                    ...choice,
                    offClosureKinds: on
                      ? [...choice.offClosureKinds, kind]
                      : choice.offClosureKinds.filter((k) => k !== kind),
                  })
                }
              >
                {CLOSURE_KIND_LABELS[kind] ?? kind}
              </Checkbox>
            ))}
          </fieldset>
          <fieldset className="field">
            <legend>Le proprie presenze</legend>
            <Checkbox
              disabled={!edit}
              checked={choice.selfRecording ?? false}
              onChange={(selfRecording) => setChoice({ ...choice, selfRecording })}
            >
              Chi lavora in segreteria può registrare le proprie timbrature, chiudere il proprio
              mese e accreditarsi ore nella banca delle ore
            </Checkbox>
          </fieldset>
          <p className="label">
            Se non lo spunti, le presenze e le ore di chi lavora in segreteria le registra un’altra
            persona dell’ufficio o la presidenza.
          </p>
          <p className="label">
            Le feste nazionali sono sempre libere. Nelle altre chiusure l’orario resta dovuto: le
            ore non lavorate vanno nella banca delle ore, da recuperare. Il giorno si compensa: chi
            entra tardi ed esce più tardi non deve nulla.
          </p>
        </div>
      )}
    </Block>
  );
}
