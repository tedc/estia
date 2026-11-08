'use client';

import { BooksIcon } from '@phosphor-icons/react';
import { TextbookCapsSettingsSchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { parseEuro } from '@/lib/format';

const LEVELS = [1, 2, 3, 4, 5] as const;
const asEuro = (cents: number | null) =>
  cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');

/**
 * The spending caps of the books by year of course, how far the teachers' board may go above
 * them with a motivated deliberation, and how much lower they are for mixed and digital books
 * (DM 781/2013): figures of the school, which copies those of its kind of school.
 */
export function TextbookCapsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/textbook-caps-settings', { schema: TextbookCapsSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const caps = LEVELS.map((l) => String(f.get(`cap${l}`) ?? '').trim());
    const capsCents = caps.map((c) => (c ? parseEuro(c) : null));
    const wrong = caps.findIndex((c, i) => c !== '' && (capsCents[i] ?? 0) <= 0);
    if (wrong >= 0) {
      toast.error(
        new Error(`Il tetto della ${wrong + 1}ª non è un importo: scrivilo come 294,00.`),
      );
      return;
    }
    const body = {
      capsCents,
      tolerancePercent: Number(f.get('tolerancePercent')),
      mixedReductionPercent: Number(f.get('mixedReductionPercent')),
      digitalReductionPercent: Number(f.get('digitalReductionPercent')),
    };
    const ok = await toast.run(
      () => call('/school/textbook-caps-settings', { method: 'POST', body }),
      'Tetti di spesa dei libri salvati',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Libri di testo: tetti di spesa"
      hint="Copia i tetti del decreto per il tuo tipo di scuola; vuoto = nessun tetto"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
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
          <fieldset className="form-row">
            <legend className="label">
              <BooksIcon aria-hidden="true" /> Tetto per anno di corso, in euro
            </legend>
            {LEVELS.map((l) => (
              <label key={l} className="field">
                {l}ª
                <input
                  name={`cap${l}`}
                  inputMode="decimal"
                  defaultValue={asEuro(data.capsCents[l - 1] ?? null)}
                  placeholder="–"
                />
              </label>
            ))}
          </fieldset>
          <div className="form-row">
            <label className="field">
              Sforamento con delibera motivata (%)
              <input
                type="number"
                name="tolerancePercent"
                min={0}
                max={100}
                step={1}
                required
                defaultValue={data.tolerancePercent}
              />
            </label>
            <label className="field">
              Riduzione se tutti misti o digitali (%)
              <input
                type="number"
                name="mixedReductionPercent"
                min={0}
                max={100}
                step={1}
                required
                defaultValue={data.mixedReductionPercent ?? 10}
                aria-describedby="textbook-reduction-hint"
              />
            </label>
            <label className="field">
              Riduzione se tutti solo digitali (%)
              <input
                type="number"
                name="digitalReductionPercent"
                min={0}
                max={100}
                step={1}
                required
                defaultValue={data.digitalReductionPercent ?? 30}
                aria-describedby="textbook-reduction-hint"
              />
            </label>
          </div>
          <p id="textbook-reduction-hint" className="label">
            Il tetto di una classe si abbassa quando tutti i libri obbligatori sono in versione
            mista o digitale (DM 781/2013: 10% e 30%). Basta un libro cartaceo per tenere il tetto
            pieno.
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
