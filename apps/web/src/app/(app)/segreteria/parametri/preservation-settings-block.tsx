'use client';

import { ArchiveIcon, CalendarCheckIcon } from '@phosphor-icons/react';
import { PRESERVATION_MODES, PreservationSettingsSchema } from '@registro/contracts';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { PRESERVATION_MODE_LABELS } from '@/lib/format';

/**
 * How the daily register of protocol goes to preservation (PROT-1): through the conservatore
 * linked to the registro or by hand on its portal, whether days with no entry are sent too, and
 * within how many working days. The presidenza and the DSGA change it.
 */
export function PreservationSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const mayChange = can.presidenza || can.has('protocol.cancel');
  const { data, error, reload } = useLoad(
    () => call('/school/preservation-settings', { schema: PreservationSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      mode: String(f.get('mode')),
      sendsEmptyDays: f.get('sendsEmptyDays') === 'on',
      deadlineWorkingDays: Number(f.get('deadlineWorkingDays')),
      workingSaturday: f.get('workingSaturday') === 'on',
    };
    if (
      await toast.run(
        () => call('/school/preservation-settings', { method: 'POST', body }),
        'Conservazione del registro di protocollo salvata',
      )
    )
      void reload();
  }

  return (
    <Block
      title="Conservazione del registro di protocollo"
      hint="Il registro giornaliero va al sistema di conservazione entro la giornata lavorativa successiva"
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
          <div className="form-row">
            <SelectField
              label="Come si versa"
              name="mode"
              defaultValue={data.mode}
              disabled={!mayChange}
              options={PRESERVATION_MODES.map(
                (m) => [m, PRESERVATION_MODE_LABELS[m] ?? m] as const,
              )}
            />
            <label className="field">
              Entro quanti giorni lavorativi
              <input
                type="number"
                name="deadlineWorkingDays"
                min={1}
                max={10}
                step={1}
                required
                disabled={!mayChange}
                defaultValue={data.deadlineWorkingDays}
                aria-describedby="preservation-hint"
              />
            </label>
          </div>
          <Checkbox
            name="sendsEmptyDays"
            defaultChecked={data.sendsEmptyDays}
            disabled={!mayChange}
          >
            <ArchiveIcon aria-hidden="true" /> Versa anche i giorni senza registrazioni
          </Checkbox>
          <Checkbox
            name="workingSaturday"
            defaultChecked={data.workingSaturday}
            disabled={!mayChange}
          >
            <CalendarCheckIcon aria-hidden="true" /> La segreteria lavora anche il sabato
          </Checkbox>
          <p id="preservation-hint" className="label">
            Con «a mano» la segreteria carica il CSV sul portale del conservatore e registra qui
            l’identificativo del pacchetto. I giorni lavorativi vanno dal lunedì al venerdì (anche
            il sabato, se la segreteria lavora quel giorno), senza le festività nazionali, il santo
            patrono e le chiusure della scuola inserite nel calendario.
          </p>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!mayChange}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
