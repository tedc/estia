'use client';

import { BellRingingIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import {
  PLAN_REMINDER_RECIPIENTS,
  PlanDeadlinesSchema,
  PlanRemindersResultSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { PLAN_REMINDER_RECIPIENT_LABELS } from '@/lib/format';

/**
 * The reminder of the deadlines of PEI, PDP and PFI (PLAN-6): whether it goes out, how many days
 * before an open deadline, and to whom. The worker sends it every day, once per deadline; the
 * presidenza can send it now.
 */
export function PlanReminderBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const loaded = useLoad(
    async () => ({
      // Null: the deadlines are for the presidenza and the inclusion referent only.
      settings: await call('/school/plan-deadlines', { schema: PlanDeadlinesSchema }).catch(
        () => null,
      ),
    }),
    [call],
  );
  const { error, reload } = loaded;
  const data = loaded.data ? loaded.data.settings : undefined;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [last, setLast] = useState<{ deadlines: number; queued: number } | null>(null);
  const on = enabled ?? (data ? data.reminderDays !== null : true);
  const edit = can.presidenza;

  async function save(form: HTMLFormElement) {
    if (!data) return;
    const f = new FormData(form);
    // Only the reminder: the deadlines are saved by their own block, and a deadline left to the
    // register's default must stay null.
    const body = {
      reminderDays: on ? Number(f.get('reminderDays')) : null,
      reminderTo: PLAN_REMINDER_RECIPIENTS.filter((r) => f.getAll('reminderTo').includes(r)),
    };
    const ok = await toast.run(
      () => call('/school/plan-deadlines', { method: 'POST', body }),
      'Promemoria delle scadenze salvato',
    );
    if (ok) {
      setEnabled(null);
      void reload();
    }
  }

  async function sendNow() {
    await toast.run(async () => {
      setLast(
        await call('/plan-deadlines/reminders', {
          method: 'POST',
          body: {},
          schema: PlanRemindersResultSchema,
        }),
      );
    }, 'Promemoria messi in coda');
  }

  return (
    <Block
      title="Promemoria delle scadenze dei piani"
      hint="Prima di una scadenza di PEI, PDP o PFI ancora aperta, una volta sola"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {data === undefined ? (
        <Loading rows={2} />
      ) : data === null ? (
        <p className="label" style={{ marginTop: 12 }}>
          Il promemoria lo decide la presidenza.
        </p>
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
          <Checkbox checked={on} onChange={setEnabled} disabled={!edit}>
            <BellRingingIcon aria-hidden="true" /> Manda il promemoria delle scadenze
          </Checkbox>
          {on ? (
            <label className="field">
              Giorni prima della scadenza
              <input
                type="number"
                name="reminderDays"
                min={0}
                max={120}
                step={1}
                required
                defaultValue={data.reminderDays ?? 14}
                disabled={!edit}
                aria-describedby="plan-reminder-hint"
              />
            </label>
          ) : null}
          <fieldset className="field">
            <legend>Chi riceve il promemoria</legend>
            <div className="form-row" style={{ flexWrap: 'wrap' }}>
              {PLAN_REMINDER_RECIPIENTS.map((r) => (
                <Checkbox
                  key={r}
                  name="reminderTo"
                  value={r}
                  defaultChecked={data.reminderTo.includes(r)}
                  disabled={!edit}
                >
                  {PLAN_REMINDER_RECIPIENT_LABELS[r] ?? r}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          <p id="plan-reminder-hint" className="label">
            Con 0 arriva il giorno della scadenza. Dice solo che una scadenza si avvicina, mai il
            contenuto del piano, e non va mai alla famiglia. Arriva dove la persona riceve subito le
            notifiche delle scadenze.
          </p>
          <div className="form-row">
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!edit}
            >
              Salva
            </button>
            <button
              type="button"
              className="btn small line"
              style={{ width: 'fit-content' }}
              disabled={!edit || !on}
              onClick={() => void sendNow()}
            >
              <PaperPlaneTiltIcon aria-hidden="true" /> Manda ora i promemoria
            </button>
          </div>
          {last ? (
            <p className="label" role="status">
              {last.deadlines === 0
                ? 'Nessuna scadenza nuova da ricordare: ognuna si ricorda una volta sola.'
                : `${last.deadlines} ${last.deadlines === 1 ? 'scadenza ricordata' : 'scadenze ricordate'}, ${last.queued} ${last.queued === 1 ? 'notifica' : 'notifiche'} in coda.`}
            </p>
          ) : null}
        </form>
      )}
    </Block>
  );
}
