'use client';

import { PaperRegisterSettingsSchema } from '@registro/contracts';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const LESSON_CHOICES = [
  ['register', 'Solo nel registro'],
  ['paper', 'Solo sul foglio del giorno'],
  ['both', 'Nel registro o sul foglio'],
] as const;

const ROLL_CALL_CHOICES = [
  ['register', 'Il docente, dal telefono'],
  ['paper', 'La segreteria, dal foglio spuntato'],
  ['both', 'Il docente o la segreteria'],
] as const;

/**
 * The class register on paper (HYB-11): where the teachers sign their hours (the register only
 * until the school chooses), who saves the roll call at the assembly point of an evacuation.
 */
export function PaperRegisterBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/paper-register-settings', { schema: PaperRegisterSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      lessonSignature: String(f.get('lessonSignature')),
      evacuationRollCall: String(f.get('evacuationRollCall')),
    };
    const ok = await toast.run(
      () => call('/school/paper-register-settings', { method: 'POST', body }),
      'Scelte sul registro di carta salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Registro su carta"
      hint="Per i giorni senza rete o un docente senza dispositivo: la segreteria riporta il foglio"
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
          <SelectField
            label="Dove il docente firma le ore"
            name="lessonSignature"
            defaultValue={data.lessonSignature}
            options={LESSON_CHOICES}
            disabled={!can.presidenza}
          />
          <p className="label">
            Con il foglio, la segreteria o la vicepresidenza segna «firmata sul foglio»: l’ora conta
            come firmata, il docente può ancora firmarla nel registro e quella firma vale per prima.
          </p>
          <SelectField
            label="Chi salva l’appello al punto di raccolta"
            name="evacuationRollCall"
            defaultValue={data.evacuationRollCall}
            options={ROLL_CALL_CHOICES}
            disabled={!can.presidenza}
          />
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
