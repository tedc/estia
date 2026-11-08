'use client';

import { StampIcon } from '@phosphor-icons/react';
import { ProtocolSegnaturaSettingsSchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const FIELDS = [
  ['ipaCode', 'Codice IPA della scuola', 'per esempio istsc_fiis01200x'],
  ['aooCode', 'Codice dell’AOO', 'l’area organizzativa omogenea, come su IndicePA'],
  ['registerCode', 'Codice del registro di protocollo', 'il registro dell’AOO, come su IndicePA'],
] as const;

/**
 * The codes of the segnatura di protocollo (PROT-7): the school's codice IPA, AOO and register,
 * as on IndicePA. Until all three are written the entries carry no segnatura. Who answers for
 * the protocol service (the principal, the DSGA) writes them; the API checks them.
 */
export function SegnaturaSettingsBlock({ mayChange }: { mayChange: boolean }) {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/protocol-segnatura-settings', { schema: ProtocolSegnaturaSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const code = (name: string) => {
      const value = String(f.get(name) ?? '').trim();
      return value === '' ? null : value;
    };
    const body = {
      ipaCode: code('ipaCode'),
      aooCode: code('aooCode'),
      registerCode: code('registerCode'),
    };
    const ok = await toast.run(
      () => call('/school/protocol-segnatura-settings', { method: 'POST', body }),
      'Codici della segnatura salvati',
    );
    if (ok) void reload();
  }

  const complete = Boolean(data?.ipaCode && data.aooCode && data.registerCode);
  return (
    <Block
      title="Segnatura di protocollo"
      hint={
        complete
          ? 'Ogni registrazione riceve il timbro e il Segnatura.xml con questi codici'
          : 'Senza i tre codici le registrazioni non hanno la segnatura'
      }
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
          <p className="label">
            <StampIcon aria-hidden /> I codici della scuola come sono registrati su IndicePA (DPR
            445/2000, art. 55; Linee guida AgID, allegato 6): lettere, cifre e trattino basso.
            Valgono per le registrazioni da adesso; lascia vuoto un codice che non hai ancora.
          </p>
          {FIELDS.map(([name, label, hint]) => (
            <div key={name}>
              <label className="field">
                {label}
                <input
                  name={name}
                  maxLength={40}
                  pattern="[A-Za-z0-9_]+"
                  defaultValue={data[name] ?? ''}
                  aria-describedby={`segnatura-${name}-hint`}
                  readOnly={!mayChange}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <p id={`segnatura-${name}-hint`} className="label">
                {hint}
              </p>
            </div>
          ))}
          {mayChange ? (
            <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
              Salva i codici
            </button>
          ) : (
            <p className="label">
              Li scrivono il dirigente o il DSGA, responsabili del protocollo.
            </p>
          )}
        </form>
      )}
    </Block>
  );
}
