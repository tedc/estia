'use client';

import { ClassTimetableSchema, type SlotTime, SlotTimeSchema } from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { DateField, TimeField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ConfirmDialog, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, formatMinutes, ordinal, todayIso } from '@/lib/format';

/** The bell schedule of the school and the state of each class timetable. */
export default function OfficeTimetablePage() {
  const { call, directory } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [ending, setEnding] = useState<SlotTime | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [slots, timetables] = await Promise.all([
      call(`/slot-times?on=${today}`, { schema: z.array(SlotTimeSchema) }),
      Promise.all(
        (directory?.classes ?? []).map(async (c) => ({
          cls: c,
          t: await call(`/classes/${c.id}/timetable?on=${today}`, { schema: ClassTimetableSchema }),
        })),
      ),
    ]);
    return { slots, timetables };
  }, [call, directory, today]);

  async function addSlot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const ok = await toast.run(
      () =>
        call('/slot-times', {
          method: 'POST',
          body: {
            slot: Number(f.get('slot')),
            startsAt: f.get('startsAt'),
            endsAt: f.get('endsAt'),
            validFrom: f.get('validFrom'),
          },
        }),
      'Campanella aggiunta',
    );
    if (ok) void reload();
  }
  async function endSlot(id: string) {
    if (
      await toast.run(
        () => call(`/slot-times/${id}/end`, { method: 'POST', body: { validTo: today } }),
        'Orario chiuso da oggi',
      )
    ) {
      setEnding(null);
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const next = Math.max(0, ...data.slots.map((s) => s.slot)) + 1;
  const last = data.slots.find((s) => s.slot === next - 1);
  return (
    <>
      <PageHead
        title="Orario e campanelle"
        subtitle="Le ore della giornata valgono per tutta la scuola."
        aside={
          <Link className="btn line" href="/segreteria/orario/generatore">
            Generatore dell’orario
          </Link>
        }
      />
      <div className="cols">
        <Block title="Campanelle" hint={`Valide oggi, ${formatDate(today)}`}>
          {data.slots.length === 0 ? (
            <p className="empty">
              Nessuna campanella: senza, ritardi e uscite non si collocano nell’ora giusta.
            </p>
          ) : (
            <Scroll style={{ marginTop: 8 }}>
              <table className="table">
                <caption className="sr-only">Campanelle valide oggi</caption>
                <thead>
                  <tr>
                    <th scope="col">Ora</th>
                    <th scope="col">Inizio</th>
                    <th scope="col">Fine</th>
                    <th scope="col" className="r">
                      <span className="sr-only">Azioni</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.slots.map((s) => (
                    <tr key={s.id}>
                      <th scope="row">{ordinal(s.slot)}</th>
                      <td className="num">{s.startsAt}</td>
                      <td className="num">{s.endsAt}</td>
                      <td className="r">
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Chiudi da oggi la ${ordinal(s.slot)} ora`}
                          onClick={() => setEnding(s)}
                        >
                          Chiudi da oggi
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
          <form className="form-row" style={{ marginTop: 12 }} onSubmit={addSlot}>
            <label className="field">
              Ora
              <input name="slot" type="number" min={1} max={12} defaultValue={next} required />
            </label>
            <TimeField
              label="Inizio"
              name="startsAt"
              defaultValue={last?.endsAt ?? '08:00'}
              required
            />
            <TimeField label="Fine" name="endsAt" required />
            <DateField label="Valida dal" name="validFrom" defaultValue={today} required />
            <button type="submit" className="btn">
              Aggiungi
            </button>
          </form>
        </Block>
        <Block title="Orari delle classi" className="wide">
          <Scroll style={{ marginTop: 8 }}>
            <table className="table">
              <caption className="sr-only">Orari delle classi</caption>
              <thead>
                <tr>
                  <th scope="col">Classe</th>
                  <th scope="col" className="r">
                    Ore a settimana
                  </th>
                  <th scope="col" className="r">
                    Monte ore annuo
                  </th>
                  <th scope="col" className="r">
                    <span className="sr-only">Apri</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.timetables.map(({ cls, t }) => (
                  <tr key={cls.id}>
                    <th scope="row">{cls.name}</th>
                    <td className="r num">
                      {t.entries.length ? (
                        formatMinutes(t.weeklyMinutes)
                      ) : (
                        <span className="tag amber">Da caricare</span>
                      )}
                    </td>
                    <td className="r num">
                      {t.annualMinutes ? formatMinutes(t.annualMinutes) : '–'}
                    </td>
                    <td className="r">
                      <Link className="btn small line" href={`/classi/${cls.id}/orario`}>
                        Modifica<span className="sr-only"> l’orario della {cls.name}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        </Block>
      </div>
      {ending ? (
        <ConfirmDialog
          title={`Chiudi da oggi la ${ordinal(ending.slot)} ora`}
          confirm="Chiudi da oggi"
          danger
          onClose={() => setEnding(null)}
          onConfirm={() => endSlot(ending.id)}
        >
          <p>
            La campanella della {ordinal(ending.slot)} ora ({ending.startsAt}–{ending.endsAt}) non
            vale più da oggi, il {formatDate(today)}, per tutta la scuola: registro, orari delle
            classi e supplenze non la mostrano più. Le ore già passate restano come erano.
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
