'use client';

import { type DisciplinePaperSettings, DisciplinePaperSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Channel = DisciplinePaperSettings['measureNotice'];
type Scope = DisciplinePaperSettings['noteAcknowledgementScope'];

const CHANNELS: readonly { value: Channel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e su carta',
    hint: 'Vale l’uno o l’altro: su carta resta solo chi non l’ha fatto nel registro.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'La famiglia lo fa con il proprio accesso; la carta non serve.',
  },
  {
    value: 'paper',
    label: 'Solo su carta',
    hint: 'Il registro non lo chiede alla famiglia; la scuola registra la carta firmata.',
  },
];

const STEPS: readonly { key: 'measureNotice' | 'appeal' | 'noteAcknowledgement'; label: string }[] =
  [
    { key: 'measureNotice', label: 'Comunicazione del provvedimento' },
    { key: 'appeal', label: 'Ricorso all’organo di garanzia' },
    { key: 'noteAcknowledgement', label: '«Visto» delle note' },
  ];

const SCOPES: readonly { value: Scope; label: string }[] = [
  { value: 'disciplinary', label: 'Le note disciplinari' },
  { value: 'all', label: 'Tutte le note che la famiglia vede' },
  { value: 'none', label: 'Nessuna nota' },
];

/**
 * Provvedimenti and notes between paper and register (HYB-8): the school decides, for the notice
 * of a measure, the appeal and the «visto» of a note, whether they are taken in the register, on
 * paper, or both; and which notes ask the «visto». Starts with both, for the disciplinary notes.
 */
export function DisciplinePaperBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/discipline-paper-settings', { schema: DisciplinePaperSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<DisciplinePaperSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) &&
    choice !== null &&
    (STEPS.some(({ key }) => choice[key] !== data?.[key]) ||
      choice.noteAcknowledgementScope !== data?.noteAcknowledgementScope);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/discipline-paper-settings', { method: 'POST', body: choice }),
      'Scelte salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Provvedimenti e note: registro e carta"
      hint="Presa visione, ricevuta, ricorso e «visto»: sceglie la scuola"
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
        <>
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
          <div className="form-row" style={{ marginTop: 8 }}>
            <SelectField
              label="Note che chiedono il «visto»"
              disabled={!edit}
              value={choice.noteAcknowledgementScope}
              onChange={(value) => setChoice({ ...choice, noteAcknowledgementScope: value })}
              options={SCOPES.map((s) => [s.value, s.label] as const)}
            />
          </div>
        </>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Su carta: la segreteria stampa la lettera del provvedimento e registra la ricevuta firmata e
        i ricorsi arrivati in segreteria o via PEC, con il giorno di presentazione; il docente segna
        il «visto» firmato sul diario. Ogni registrazione si annulla con un motivo.
      </p>
    </Block>
  );
}
