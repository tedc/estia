'use client';

import { BankIcon } from '@phosphor-icons/react';
import { PaymentSettingsSchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/**
 * The school as creditor on its pagoPA notices (PAG-3): the name printed, the codice fiscale of
 * the school (without it no notice is printed), the CBILL code and the contacts of the office.
 * The DSGA and the dirigente change it; the rest of the staff reads it.
 */
export function CreditorSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/payment-settings', { schema: PaymentSettingsSchema }),
    [call],
  );
  const edit = can.roles.includes('principal') || can.roles.includes('dsga');
  const text = (value: FormDataEntryValue | null) => {
    const v = String(value ?? '').trim();
    return v ? v : null;
  };

  return (
    <Block
      title="La scuola sull’avviso pagoPA"
      hint="Cosa stampano l’avviso e la ricevuta: senza codice fiscale l’avviso non si stampa"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = {
              creditorName: text(f.get('creditorName')),
              creditorTaxCode: text(f.get('creditorTaxCode')),
              cbillCode: text(f.get('cbillCode')),
              creditorInfo: text(f.get('creditorInfo')),
            };
            void (async () => {
              if (
                await toast.run(
                  () => call('/school/payment-settings', { method: 'POST', body }),
                  'Dati dell’avviso salvati',
                )
              )
                void reload();
            })();
          }}
        >
          {!data.creditorTaxCode ? (
            <p className="callout">
              <BankIcon aria-hidden size={16} /> Manca il codice fiscale della scuola: le famiglie
              vedono il codice avviso ma non possono ancora scaricare l’avviso da stampare.
            </p>
          ) : null}
          <div className="form-row">
            <label className="field">
              Codice fiscale della scuola (11 cifre)
              <input
                name="creditorTaxCode"
                inputMode="numeric"
                maxLength={20}
                defaultValue={data.creditorTaxCode ?? ''}
                disabled={!edit}
              />
            </label>
            <label className="field">
              Codice CBILL (facoltativo, 5 caratteri)
              <input
                name="cbillCode"
                maxLength={10}
                defaultValue={data.cbillCode ?? ''}
                disabled={!edit}
              />
            </label>
          </div>
          <label className="field">
            Nome stampato come ente creditore (vuoto: il nome della scuola)
            <input
              name="creditorName"
              maxLength={140}
              defaultValue={data.creditorName ?? ''}
              disabled={!edit}
            />
          </label>
          <label className="field">
            Contatti dell’ufficio pagamenti (facoltativo)
            <input
              name="creditorInfo"
              maxLength={200}
              placeholder="Ufficio contabilità, telefono, email"
              defaultValue={data.creditorInfo ?? ''}
              disabled={!edit}
            />
          </label>
          {!edit ? (
            <p className="label">Questi dati li cambiano il DSGA e il dirigente scolastico.</p>
          ) : null}
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
