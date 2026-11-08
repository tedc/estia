'use client';

import { TabelloneSettingsSchema } from '@registro/contracts';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const SUSPENSION = [
  ['shown', '«Sospensione del giudizio», senza le materie'],
  ['pending', '«Esito in attesa» fino a settembre'],
] as const;

/**
 * The tabellone published to the families of the class after the final scrutinio: only
 * «ammesso / non ammesso» (Garante privacy). The school chooses how a suspended judgement reads
 * there before September and for how many days the tabellone stays visible.
 */
export function TabelloneSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/tabellone-settings', { schema: TabelloneSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const days = String(f.get('visibleDays') ?? '').trim();
    const body = {
      suspension: f.get('suspension'),
      visibleDays: days === '' ? null : Number(days),
    };
    const ok = await toast.run(
      () => call('/school/tabellone-settings', { method: 'POST', body }),
      'Scelte sul tabellone salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Tabellone alle famiglie"
      hint="Solo ammesso o non ammesso: mai voti, medie, crediti o carenze (Garante privacy)"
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
            label="Come compare il giudizio sospeso prima di settembre"
            name="suspension"
            required
            options={SUSPENSION}
            defaultValue={data.suspension}
            hint="Dopo le prove di settembre il tabellone mostra l’esito deciso dal consiglio."
          />
          <label className="field">
            Giorni di pubblicazione (vuoto = senza limite)
            <input
              type="number"
              name="visibleDays"
              min={1}
              max={366}
              step={1}
              defaultValue={data.visibleDays ?? ''}
              aria-describedby="tabellone-days-hint"
            />
          </label>
          <p id="tabellone-days-hint" className="label">
            Passati questi giorni dalla pubblicazione, famiglie e studenti non vedono più il
            tabellone; la pagella resta.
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
