'use client';

import { ArrowUUpLeftIcon } from '@phosphor-icons/react';
import { RefundSettingsSchema } from '@registro/contracts';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/**
 * Refunds of paid pagoPA notices (PAG-6), as the school's regulation of the contributions says:
 * whether part of the amount may be given back and whether the reference of the bank transfer is
 * required. The DSGA records the refunds in «Pagamenti»; the presidenza changes these choices.
 */
export function RefundSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/refund-settings', { schema: RefundSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      partialAllowed: f.get('partialAllowed') === 'on',
      transferReferenceRequired: f.get('transferReferenceRequired') === 'on',
    };
    const ok = await toast.run(
      () => call('/school/refund-settings', { method: 'POST', body }),
      'Scelte sui rimborsi salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Rimborsi dei pagamenti"
      hint="Come dice il regolamento dei contributi deliberato dal Consiglio d’istituto"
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
          <Checkbox name="partialAllowed" defaultChecked={data.partialAllowed}>
            Si può rimborsare anche solo una parte dell’importo (per esempio le spese di un viaggio
            già sostenute restano trattenute)
          </Checkbox>
          <Checkbox
            name="transferReferenceRequired"
            defaultChecked={data.transferReferenceRequired}
          >
            Il rimborso si registra solo con il riferimento del bonifico (CRO o TRN)
          </Checkbox>
          <p className="label">
            Il rimborso si fa con un bonifico, fuori da pagoPA: l’avviso resta pagato nello storico,
            con il rimborso accanto.
          </p>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!can.presidenza}
          >
            <ArrowUUpLeftIcon aria-hidden="true" /> Salva
          </button>
        </form>
      )}
    </Block>
  );
}
