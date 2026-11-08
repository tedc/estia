'use client';

import { RecoveryOptOutSettingsSchema } from '@registro/contracts';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/**
 * Not using the recovery course (REC-2, O.M. 92/2007, art. 7): whether a student of age declares
 * on their own, and within how many days of the final scrutinio. The presidenza changes it.
 */
export function RecoveryOptOutBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/recovery-opt-out-settings', { schema: RecoveryOptOutSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const values = new FormData(form);
    const days = String(values.get('deadlineDays') ?? '').trim();
    const body = {
      adultStudentDeclares: values.get('adultStudentDeclares') === 'on',
      deadlineDays: days === '' ? null : Number(days),
    };
    const ok = await toast.run(
      () => call('/school/recovery-opt-out-settings', { method: 'POST', body }),
      'Regole della rinuncia al corso salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Rinuncia ai corsi di recupero"
      hint="La famiglia dichiara di non avvalersi del corso; lo studente sostiene comunque la prova"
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
          <Checkbox
            name="adultStudentDeclares"
            defaultChecked={data.adultStudentDeclares}
            disabled={!can.presidenza}
          >
            Lo studente maggiorenne dichiara da sé
          </Checkbox>
          <label className="field">
            Giorni dalla chiusura dello scrutinio finale per dichiarare
            <input
              type="number"
              name="deadlineDays"
              min={1}
              max={120}
              step={1}
              defaultValue={data.deadlineDays ?? ''}
              disabled={!can.presidenza}
              aria-describedby="opt-out-deadline-hint"
            />
          </label>
          <p id="opt-out-deadline-hint" className="label">
            Vuoto: nessun termine. La segreteria registra anche una dichiarazione consegnata su
            carta, con la sua data, che deve stare nel termine.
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
