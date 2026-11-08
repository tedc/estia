'use client';

import { BellRingingIcon } from '@phosphor-icons/react';
import { MeetingReminderSettingsSchema } from '@registro/contracts';
import { useState } from 'react';
import { Checkbox, TimeField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/**
 * The reminder of a booked parent-teacher meeting (MEE-3): whether the family gets one, how many
 * days before and at what time. A booking keeps the reminder it was given when made.
 */
export function MeetingReminderBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/meeting-reminder-settings', { schema: MeetingReminderSettingsSchema }),
    [call],
  );
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const on = enabled ?? (data ? data.daysBefore !== null : true);

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      daysBefore: on ? Number(f.get('daysBefore')) : null,
      time: String(f.get('time') ?? data?.time ?? '18:00'),
    };
    const ok = await toast.run(
      () => call('/school/meeting-reminder-settings', { method: 'POST', body }),
      'Promemoria dei colloqui salvato',
    );
    if (ok) {
      setEnabled(null);
      void reload();
    }
  }

  return (
    <Block
      title="Promemoria dei colloqui"
      hint="La famiglia che prenota riceve un promemoria prima del colloquio, dove riceve subito le notifiche dei colloqui"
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
          <Checkbox checked={on} onChange={setEnabled} disabled={!can.presidenza}>
            <BellRingingIcon aria-hidden="true" /> Manda il promemoria alle famiglie
          </Checkbox>
          {on ? (
            <div className="form-row">
              <label className="field">
                Giorni prima del colloquio
                <input
                  type="number"
                  name="daysBefore"
                  min={0}
                  max={14}
                  step={1}
                  required
                  defaultValue={data.daysBefore ?? 1}
                  aria-describedby="meeting-reminder-hint"
                />
              </label>
              <TimeField label="Alle ore" name="time" required defaultValue={data.time} />
            </div>
          ) : null}
          <p id="meeting-reminder-hint" className="label">
            Con 1 arriva il giorno prima, con 0 la mattina stessa (se l’ora scelta viene prima del
            colloquio). Chi prenota più tardi lo riceve subito.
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
