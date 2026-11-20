'use client';

import {
  REGISTER_OVERRIDE_ROLES,
  type RegisterSettings,
  RegisterSettingsSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ROLE_LABELS } from '@/lib/format';

/**
 * The register of the class (REG-3): for how many days after a lesson who signed it may still
 * correct its topic. Every correction keeps the previous text, with who changed it and when.
 */
export function RegisterSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/register-settings', { schema: RegisterSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const body = { topicCorrectionDays: Number(new FormData(form).get('topicCorrectionDays')) };
    const ok = await toast.run(
      () => call('/school/register-settings', { method: 'POST', body }),
      'Correzione degli argomenti salvata',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Correzione degli argomenti"
      hint="Chi ha firmato l’ora corregge l’argomento; la versione precedente resta nel registro"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form
          key={JSON.stringify(data)}
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <label className="field">
            Giorni dopo la lezione in cui si può ancora correggere
            <input
              type="number"
              name="topicCorrectionDays"
              min={0}
              max={30}
              step={1}
              required
              defaultValue={data.topicCorrectionDays}
              disabled={!can.presidenza}
              aria-describedby="topic-correction-hint"
            />
          </label>
          <p id="topic-correction-hint" className="label">
            Con 0 si corregge solo il giorno della lezione. Dopo, la lezione si annulla con un
            motivo e si riscrive.
          </p>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!can.presidenza}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}

type OverrideRole = NonNullable<RegisterSettings['annulOthersRoles']>[number];

/**
 * Who annuls the acts of others in the register (SEC-7): grades, notes, absences, assessments and
 * lessons are annulled by who recorded them and by the presidenza; the school may add an office.
 */
export function AnnulOthersBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/register-settings', { schema: RegisterSettingsSchema }),
    [call],
  );
  const [roles, setRoles] = useState<OverrideRole[] | null>(null);
  useEffect(() => setRoles(data ? [...(data.annulOthersRoles ?? [])] : null), [data]);
  const changed =
    Boolean(data) &&
    JSON.stringify([...(roles ?? [])].sort()) !==
      JSON.stringify([...(data?.annulOthersRoles ?? [])].sort());

  async function save() {
    if (!data || !roles) return;
    const body = { topicCorrectionDays: data.topicCorrectionDays, annulOthersRoles: roles };
    const ok = await toast.run(
      () => call('/school/register-settings', { method: 'POST', body }),
      'Chi annulla gli atti degli altri: salvato',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Chi annulla gli atti degli altri"
      hint="Voti, note, assenze, verifiche e lezioni li annulla chi li ha registrati o la presidenza"
      action={
        can.presidenza && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!roles ? (
        <Loading rows={2} />
      ) : (
        <div className="form" style={{ marginTop: 12 }}>
          <fieldset className="field">
            <legend>Oltre alla presidenza, possono annullare</legend>
            {REGISTER_OVERRIDE_ROLES.map((role) => (
              <Checkbox
                key={role}
                disabled={!can.presidenza}
                checked={roles.includes(role)}
                onChange={(on) => setRoles(on ? [...roles, role] : roles.filter((r) => r !== role))}
              >
                {ROLE_LABELS[role] ?? role}
              </Checkbox>
            ))}
          </fieldset>
          <p className="label">
            Nessuno scrive voti o note al posto dei docenti: la segreteria trascrive gli atti
            firmati su carta indicando chi li ha firmati. Ogni annullamento ha un motivo e resta nel
            registro.
          </p>
        </div>
      )}
    </Block>
  );
}
