'use client';

import {
  type ActChannel,
  type StaffLeaveSettings,
  StaffLeaveSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const SUBMISSION: readonly { value: ActChannel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro e su carta',
    hint: 'Chi chiede usa il registro; il modulo consegnato in segreteria lo registra l’ufficio.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'Ognuno presenta la domanda dal proprio accesso; la segreteria non registra moduli.',
  },
  {
    value: 'paper',
    label: 'Solo su carta',
    hint: 'Si consegna il modulo firmato; la segreteria lo registra con la data di consegna.',
  },
];

const DECISION: readonly { value: ActChannel; label: string; hint: string }[] = [
  {
    value: 'both',
    label: 'Nel registro o sul modulo',
    hint: 'Chi decide lo fa nel registro, oppure firma il modulo e la segreteria lo registra.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'Il dirigente o il DSGA decidono dal proprio accesso.',
  },
  {
    value: 'paper',
    label: 'Solo sul modulo firmato',
    hint: 'La segreteria registra chi ha deciso e la data scritta sul modulo.',
  },
];

/**
 * Requests of the personnel between paper and register (HYB-9): the school decides where ferie,
 * permits, leaves, illness and strikes are submitted, and where they are decided. Starts with both.
 */
export function StaffRequestChannelsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/staff-leave-settings', { schema: StaffLeaveSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<StaffLeaveSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) &&
    choice !== null &&
    (choice.submissionChannel !== data?.submissionChannel ||
      choice.decisionChannel !== data?.decisionChannel);

  async function save() {
    if (!choice) return;
    if (
      await toast.run(
        () => call('/school/staff-leave-settings', { method: 'POST', body: choice }),
        'Scelte salvate',
      )
    )
      void reload();
  }

  return (
    <Block
      title="Domande del personale: registro o carta"
      hint="Ferie, permessi, congedi, malattia e sciopero"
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
        <div className="form-row" style={{ marginTop: 12 }}>
          <SelectField<ActChannel>
            label="Dove si presentano le domande"
            disabled={!edit}
            value={choice.submissionChannel ?? 'both'}
            onChange={(value) => setChoice({ ...choice, submissionChannel: value })}
            options={SUBMISSION}
          />
          <SelectField<ActChannel>
            label="Dove si decidono"
            disabled={!edit}
            value={choice.decisionChannel ?? 'both'}
            onChange={(value) => setChoice({ ...choice, decisionChannel: value })}
            options={DECISION}
          />
        </div>
      )}
      <p className="label" style={{ marginTop: 8 }}>
        Ogni domanda resta protocollata e decisa come le altre; il modulo stampabile è nello
        sportello del personale.
      </p>
    </Block>
  );
}
