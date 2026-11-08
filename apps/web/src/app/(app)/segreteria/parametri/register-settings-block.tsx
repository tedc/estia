'use client';

import { RegisterSettingsSchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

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
