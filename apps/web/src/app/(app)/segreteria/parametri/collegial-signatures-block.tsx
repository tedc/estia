'use client';

import {
  type CollegialSignatureSettings,
  CollegialSignatureSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Channel = CollegialSignatureSettings['attendance'];
type Step = 'attendance' | 'minutes' | 'board';

const CHANNELS: Record<Step, readonly { value: Channel; label: string; hint: string }[]> = {
  attendance: [
    {
      value: 'both',
      label: 'Nel registro e sul foglio',
      hint: 'Ognuno si segna presente con un tocco, oppure firma il foglio all’ingresso.',
    },
    {
      value: 'register',
      label: 'Solo nel registro',
      hint: 'Ognuno si segna presente; il segretario corregge nel registro.',
    },
    {
      value: 'paper',
      label: 'Solo sul foglio',
      hint: 'Si firma il foglio all’ingresso; il segretario lo registra nel registro.',
    },
  ],
  minutes: [
    {
      value: 'both',
      label: 'Nel registro o su carta',
      hint: 'Presidente e segretario firmano nel registro, oppure si registra il verbale firmato.',
    },
    {
      value: 'register',
      label: 'Solo nel registro',
      hint: 'Presidente e segretario firmano nel registro.',
    },
    {
      value: 'paper',
      label: 'Solo su carta',
      hint: 'Il verbale si stampa e si firma; la segreteria registra «firmato su carta».',
    },
  ],
  board: [
    {
      value: 'both',
      label: 'Nel registro o su carta',
      hint: 'Il consiglio firma nel registro, oppure si registra il tabellone firmato.',
    },
    {
      value: 'register',
      label: 'Solo nel registro',
      hint: 'Il consiglio firma nel registro.',
    },
    {
      value: 'paper',
      label: 'Solo su carta',
      hint: 'Il tabellone si stampa e si firma; la segreteria registra «firmato su carta».',
    },
  ],
};

const STEPS: readonly { key: Step; label: string }[] = [
  { key: 'attendance', label: 'Presenze alle riunioni degli organi' },
  { key: 'minutes', label: 'Firma dei verbali (riunioni e scrutini)' },
  { key: 'board', label: 'Firma del tabellone dello scrutinio' },
];

/**
 * Collegial bodies and scrutini between paper and register (HYB-7): the presidenza decides where
 * the attendance is taken and where minutes and tabellone are signed, and whether every teacher
 * of the council signs the tabellone. Starts with both forms and every teacher.
 */
export function CollegialSignaturesBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/collegial-signature-settings', { schema: CollegialSignatureSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<CollegialSignatureSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) &&
    choice !== null &&
    (STEPS.some(({ key }) => choice[key] !== data?.[key]) ||
      choice.boardTeachersSign !== data?.boardTeachersSign);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/collegial-signature-settings', { method: 'POST', body: choice }),
      'Scelte salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Presenze e firme degli organi collegiali"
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
        <Loading rows={3} />
      ) : (
        <>
          <div className="form-row" style={{ marginTop: 12 }}>
            {STEPS.map(({ key, label }) => (
              <SelectField
                key={key}
                label={label}
                disabled={!edit}
                value={choice[key]}
                onChange={(value) => setChoice({ ...choice, [key]: value })}
                options={CHANNELS[key].map((c) => ({
                  value: c.value,
                  label: c.label,
                  hint: c.hint,
                }))}
              />
            ))}
          </div>
          <div style={{ marginTop: 12 }}>
            <Checkbox
              disabled={!edit}
              checked={choice.boardTeachersSign}
              onChange={(on) => setChoice({ ...choice, boardTeachersSign: on })}
            >
              Il tabellone lo firmano tutti i docenti del consiglio, non solo presidente e
              segretario
            </Checkbox>
          </div>
        </>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Una volta firmato, nel registro o su carta, il verbale non si modifica più. Una firma su
        carta registrata per errore si annulla con il motivo; la scansione del foglio si allega.
      </p>
    </Block>
  );
}
