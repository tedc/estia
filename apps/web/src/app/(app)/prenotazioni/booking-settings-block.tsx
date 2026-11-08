'use client';

import { GearSixIcon } from '@phosphor-icons/react';
import { BOOKING_APPROVERS, BookingSettingsSchema } from '@registro/contracts';
import type { FormEvent } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const APPROVER_LABELS: Record<(typeof BOOKING_APPROVERS)[number], string> = {
  office: 'La segreteria o la presidenza',
  presidenza: 'Solo la presidenza',
};

/**
 * The school's rules for bookings: the register only suggests a starting point, the presidenza
 * decides (the office reads them).
 */
export function BookingSettingsBlock({ onChanged }: { onChanged?: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/booking-settings', { schema: BookingSettingsSchema }),
    [call],
  );
  const edit = can.presidenza;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await toast.run(
      () =>
        call('/school/booking-settings', {
          method: 'POST',
          body: {
            maxMinutes: Math.round(Number(f.get('maxHours')) * 60),
            maxRepeatWeeks: Number(f.get('maxRepeatWeeks')),
            timetableBlocks: f.get('timetableBlocks') === 'on',
            unknownBellBlocksDay: f.get('unknownBellBlocksDay') === 'on',
            approvers: String(f.get('approvers')),
          },
        }),
      'Regole delle prenotazioni salvate',
    );
    if (ok) {
      void reload();
      onChanged?.();
    }
  }

  return (
    <Block
      title="Regole delle prenotazioni"
      hint={
        edit
          ? 'Le sceglie la presidenza per tutta la scuola'
          : 'Le sceglie la presidenza: qui puoi solo leggerle'
      }
      action={<GearSixIcon size={18} aria-hidden="true" />}
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : (
        <form className="form" style={{ marginTop: 12 }} onSubmit={save}>
          <fieldset disabled={!edit} style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">Durata e ripetizione</legend>
            <div className="form-row">
              <label className="field">
                Ore al massimo per prenotazione
                <input
                  type="number"
                  name="maxHours"
                  min={0.25}
                  max={24}
                  step={0.25}
                  required
                  defaultValue={data.maxMinutes / 60}
                />
              </label>
              <label className="field">
                Settimane al massimo di una prenotazione settimanale
                <input
                  type="number"
                  name="maxRepeatWeeks"
                  min={1}
                  max={60}
                  required
                  defaultValue={data.maxRepeatWeeks}
                />
              </label>
            </div>
          </fieldset>
          <fieldset disabled={!edit} style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">Orario delle lezioni</legend>
            <div className="stack">
              <Checkbox
                name="timetableBlocks"
                defaultChecked={data.timetableBlocks}
                disabled={!edit}
              >
                Un’aula usata da una lezione dell’orario non si prenota in quell’ora
              </Checkbox>
              <Checkbox
                name="unknownBellBlocksDay"
                defaultChecked={data.unknownBellBlocksDay}
                disabled={!edit}
              >
                Se manca l’orario delle campanelle, la lezione occupa l’aula tutto il giorno
              </Checkbox>
            </div>
          </fieldset>
          <SelectField
            label="Chi approva le prenotazioni delle risorse da approvare"
            name="approvers"
            defaultValue={data.approvers}
            disabled={!edit}
            options={BOOKING_APPROVERS.map((a) => [a, APPROVER_LABELS[a]] as const)}
          />
          {edit ? (
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Salva le regole
            </button>
          ) : null}
        </form>
      )}
    </Block>
  );
}
