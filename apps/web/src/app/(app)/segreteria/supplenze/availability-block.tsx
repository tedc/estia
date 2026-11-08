'use client';

import { AvailabilityListSchema, AvailabilityTypeListSchema } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, ordinal, todayIso, WEEKDAYS } from '@/lib/format';

/**
 * The hours at disposal of the teachers (SUB-4), with the school's own type: the cover dashboard
 * proposes them in the order of the types the school chose (`cover-settings-block.tsx`).
 */
export function AvailabilityBlock({ onChanged }: { onChanged: () => void }) {
  const { call, directory } = useSession();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const today = todayIso();
  const { data, error, reload } = useLoad(
    () => call(`/staff-availability?on=${today}`, { schema: AvailabilityListSchema }),
    [call, today],
  );
  const types = useLoad(
    () => call('/availability-types', { schema: AvailabilityTypeListSchema }),
    [call, adding],
  ).data;
  const inUse = (types ?? []).filter((t) => !t.archived);
  const teachers = (directory?.members ?? []).filter((m) => m.role === 'teacher');
  const changed = () => {
    setAdding(false);
    setCancelling(null);
    void reload();
    onChanged();
  };

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const note = String(f.get('note') ?? '').trim();
    const ok = await toast.run(
      () =>
        call('/staff-availability', {
          method: 'POST',
          body: {
            teacherId: f.get('teacherId'),
            weekday: Number(f.get('weekday')),
            slot: Number(f.get('slot')),
            ...(f.get('typeId') !== 'none' ? { typeId: f.get('typeId') } : {}),
            validFrom: f.get('validFrom'),
            ...(note ? { note } : {}),
          },
        }),
      'Ora a disposizione aggiunta',
    );
    if (ok) changed();
  }

  return (
    <Block
      title="Ore a disposizione"
      hint="In vigore oggi; il cruscotto le usa con i criteri della scuola"
      action={
        <button type="button" className="btn small line" onClick={() => setAdding(true)}>
          Aggiungi
        </button>
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : data.length === 0 ? (
        <Empty title="Nessuna ora a disposizione.">
          Aggiungi le ore a disposizione, di potenziamento, di progetto e le ore «D» del sostegno:
          il cruscotto le propone prima delle ore eccedenti.
        </Empty>
      ) : (
        <Scroll style={{ marginTop: 8 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Docente</th>
                <th scope="col">Giorno e ora</th>
                <th scope="col">Tipo</th>
                <th scope="col">Dal</th>
                <th scope="col" className="r">
                  <span className="sr-only">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.teacherName}</th>
                  <td>
                    {WEEKDAYS[a.weekday]}, {ordinal(a.slot)}
                  </td>
                  <td>
                    {a.typeName ?? 'A disposizione'}
                    {a.note ? <span className="label"> ({a.note})</span> : null}
                  </td>
                  <td className="num">{formatDate(a.validFrom)}</td>
                  <td className="r">
                    <button
                      type="button"
                      className="btn small ghost"
                      aria-label={`Togli l’ora di ${a.teacherName}, ${WEEKDAYS[a.weekday]} ${ordinal(a.slot)}`}
                      onClick={() => setCancelling(a.id)}
                    >
                      Togli
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
      {adding ? (
        <Dialog title="Ora a disposizione" onClose={() => setAdding(false)}>
          <form className="form" onSubmit={add}>
            <SelectField
              label="Docente"
              name="teacherId"
              required
              options={teachers.map((t) => [t.userId, t.displayName] as const)}
            />
            <div className="form-row">
              <SelectField
                label="Giorno"
                name="weekday"
                defaultValue="1"
                options={[1, 2, 3, 4, 5, 6].map((d) => [String(d), WEEKDAYS[d] ?? ''] as const)}
              />
              <label className="field">
                Ora
                <input name="slot" type="number" min={1} max={12} defaultValue={1} required />
              </label>
            </div>
            <SelectField
              label="Tipo"
              name="typeId"
              defaultValue="none"
              options={[
                ['none', 'Nessun tipo'] as const,
                ...inUse.map((t) => [t.id, t.name] as const),
              ]}
            />
            <label className="field">
              Nota (per esempio il progetto)
              <input name="note" maxLength={200} />
            </label>
            <DateField label="Valida dal" name="validFrom" defaultValue={today} required />
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAdding(false)}>
                Annulla
              </button>
              <button type="submit" className="btn accent">
                Aggiungi
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Togli l’ora a disposizione"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/staff-availability/${cancelling}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Ora tolta',
              )
            )
              changed();
          }}
        />
      ) : null}
    </Block>
  );
}
