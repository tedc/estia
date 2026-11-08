'use client';

import { TextbookPublicationSettingsSchema } from '@registro/contracts';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { TEXTBOOK_EXPORT_SEPARATOR_LABELS } from '@/lib/format';

/**
 * The adopted books on the school's public page (`/scuole/<codice>/libri`) and the file of the
 * adoptions for booksellers and publishers: the presidenza chooses what is published and the
 * separator the recipient of the file reads.
 */
export function TextbookPublicationBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/textbook-publication-settings', { schema: TextbookPublicationSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      published: f.get('published') === 'on',
      showPrices: f.get('showPrices') === 'on',
      showRecommended: f.get('showRecommended') === 'on',
      exportSeparator: f.get('exportSeparator'),
    };
    const ok = await toast.run(
      () => call('/school/textbook-publication-settings', { method: 'POST', body }),
      'Scelte sui libri di testo salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Libri di testo sul sito"
      hint="Solo i libri deliberati dal collegio, per classe; mai chi li ha proposti"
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
          <Checkbox name="published" defaultChecked={data.published}>
            Pubblica gli elenchi dei libri adottati sulla pagina pubblica della scuola
          </Checkbox>
          <Checkbox name="showPrices" defaultChecked={data.showPrices}>
            Mostra i prezzi e il totale dei libri obbligatori
          </Checkbox>
          <Checkbox name="showRecommended" defaultChecked={data.showRecommended}>
            Mostra anche i libri consigliati
          </Checkbox>
          <SelectField
            label="Separatore del file delle adozioni"
            name="exportSeparator"
            required
            options={Object.entries(TEXTBOOK_EXPORT_SEPARATOR_LABELS)}
            defaultValue={data.exportSeparator}
            hint="Quello che legge chi riceve il file: librerie, editori, la piattaforma delle adozioni."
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
