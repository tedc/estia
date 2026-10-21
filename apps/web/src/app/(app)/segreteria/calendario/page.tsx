'use client';

import {
  CALENDAR_CLOSURE_KINDS,
  type CalendarClosure,
  NamedSchema,
  SchoolCalendarSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { CLOSURE_KIND_LABELS, formatDate, WEEKDAYS } from '@/lib/format';

/**
 * The school calendar of the year: first and last day of lessons, lesson weekdays, national
 * holidays (worked out by the API), closures of the school, a plesso or a class. The register,
 * the annual hours and the cockpit follow it.
 */
export default function CalendarPage() {
  const { call, directory, className } = useSession();
  const toast = useToast();
  const { year, error: yearError } = useCurrentYear();
  const [cancelling, setCancelling] = useState<CalendarClosure | null>(null);
  const { data, error, reload } = useLoad(async () => {
    if (!year) return null;
    const [calendar, campuses] = await Promise.all([
      call(`/school-years/${year.id}/calendar`, { schema: SchoolCalendarSchema }),
      call('/campuses', { schema: z.array(NamedSchema) }),
    ]);
    return { calendar, campuses };
  }, [call, year?.id]);

  async function post(path: string, body: unknown, done: string, form?: HTMLFormElement) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) {
      form?.reset();
      void reload();
    }
  }

  if (error || yearError) return <ErrorNote error={error ?? yearError ?? ''} retry={reload} />;
  if (!year)
    return (
      <>
        <PageHead title="Calendario scolastico" />
        <Empty title="Nessun anno scolastico.">Crealo in «Anno e periodi».</Empty>
      </>
    );
  if (!data) return <Loading />;
  const c = data.calendar;
  const closures = [...c.closures].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const campusName = (id: string) => data.campuses.find((x) => x.id === id)?.name ?? 'Plesso';

  return (
    <>
      <PageHead
        title="Calendario scolastico"
        subtitle={`Anno ${year.label}: giorni di lezione, festività e chiusure`}
        aside={
          <div className="stats">
            <Stat label="Giorni di lezione" value={c.lessonDays} />
            <Stat label="Chiusure" value={closures.filter((x) => !x.cancellation).length} />
          </div>
        }
      />
      <div className="cols">
        <Block title="Lezioni">
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void post(
                `/school-years/${year.id}/lesson-dates`,
                {
                  lessonsStartOn: String(f.get('lessonsStartOn')),
                  lessonsEndOn: String(f.get('lessonsEndOn')),
                },
                'Date delle lezioni salvate',
              );
            }}
          >
            <div className="form-row">
              <label className="field">
                Primo giorno di lezione
                <input
                  type="date"
                  name="lessonsStartOn"
                  required
                  defaultValue={c.lessonsStartOn ?? year.startsOn}
                  min={year.startsOn}
                  max={year.endsOn}
                />
              </label>
              <label className="field">
                Ultimo giorno di lezione
                <input
                  type="date"
                  name="lessonsEndOn"
                  required
                  defaultValue={c.lessonsEndOn ?? ''}
                  min={year.startsOn}
                  max={year.endsOn}
                />
              </label>
            </div>
            <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
              Salva le date
            </button>
          </form>
          <form
            className="form"
            style={{ marginTop: 20 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void post(
                '/school/calendar-settings',
                {
                  lessonWeekdays: f.getAll('lessonWeekdays').map(Number),
                  annualMinutesBasis: String(f.get('annualMinutesBasis')),
                },
                'Giorni della settimana salvati',
              );
            }}
          >
            <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ marginBottom: 6 }}>
                Giorni di lezione della settimana
              </legend>
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <label key={d} className="check">
                  <input
                    type="checkbox"
                    name="lessonWeekdays"
                    value={d}
                    defaultChecked={c.lessonWeekdays.includes(d)}
                  />{' '}
                  {WEEKDAYS[d]}
                </label>
              ))}
            </fieldset>
            <label className="field">
              Monte ore annuo calcolato su
              <select name="annualMinutesBasis" defaultValue={c.annualMinutesBasis}>
                <option value="teaching_weeks">Le settimane di lezione dell’ordinamento</option>
                <option value="calendar">I giorni di lezione del calendario</option>
              </select>
            </label>
            <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
              Salva
            </button>
          </form>
        </Block>
        <Block title="Festività nazionali" hint={`${c.nationalHolidays.length}`}>
          <ul className="plain stack tight" style={{ marginTop: 12 }}>
            {c.nationalHolidays.map((h) => (
              <li key={h.date}>
                <span className="num">{formatDate(h.date)}</span>{' '}
                <span className="label">{h.name}</span>
              </li>
            ))}
          </ul>
        </Block>
      </div>

      <Block
        title="Chiusure e sospensioni"
        hint="Vacanze, ponti, festa del patrono, chiusure di un plesso o di una classe"
      >
        {closures.length === 0 ? (
          <Empty title="Nessuna chiusura.">
            Aggiungi vacanze di Natale e di Pasqua, ponti e festa del patrono qui sotto: il registro
            non chiede firme in quei giorni.
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Quando</th>
                  <th scope="col">Che cosa</th>
                  <th scope="col">Per chi</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {closures.map((x) => (
                  <tr key={x.id} className={x.cancellation ? 'cancelled' : undefined}>
                    <th scope="row" className="num" style={{ whiteSpace: 'nowrap' }}>
                      {formatDate(x.startsOn)}
                      {x.endsOn !== x.startsOn ? `–${formatDate(x.endsOn)}` : ''}
                    </th>
                    <td>
                      {x.description}
                      <div className="label">
                        {CLOSURE_KIND_LABELS[x.kind]}
                        {x.cancellation ? `. Annullata: ${x.cancellation.reason}` : ''}
                      </div>
                    </td>
                    <td>
                      {x.classGroupId
                        ? className(x.classGroupId)
                        : x.campusId
                          ? campusName(x.campusId)
                          : 'Tutta la scuola'}
                    </td>
                    <td className="r">
                      {!x.cancellation ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Annulla la chiusura: ${x.description}`}
                          onClick={() => setCancelling(x)}
                        >
                          Annulla
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
        <form
          className="form"
          style={{ marginTop: 16, maxWidth: 760 }}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            const where = String(f.get('where') ?? '');
            const startsOn = String(f.get('startsOn'));
            void post(
              '/calendar-closures',
              {
                schoolYearId: year.id,
                kind: String(f.get('kind')),
                startsOn,
                endsOn: String(f.get('endsOn') || startsOn),
                description: String(f.get('description')).trim(),
                ...(where.startsWith('campus:') ? { campusId: where.slice(7) } : {}),
                ...(where.startsWith('class:') ? { classGroupId: where.slice(6) } : {}),
              },
              'Chiusura aggiunta',
              form,
            );
          }}
        >
          <h3 className="label" style={{ fontWeight: 600 }}>
            Nuova chiusura
          </h3>
          <div className="form-row">
            <label className="field">
              Tipo
              <select name="kind">
                {CALENDAR_CLOSURE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {CLOSURE_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Descrizione
              <input
                name="description"
                required
                minLength={3}
                maxLength={300}
                placeholder="Vacanze di Natale"
              />
            </label>
          </div>
          <div className="form-row">
            <label className="field">
              Dal
              <input type="date" name="startsOn" required min={year.startsOn} max={year.endsOn} />
            </label>
            <label className="field">
              Al (vuoto = un giorno)
              <input type="date" name="endsOn" min={year.startsOn} max={year.endsOn} />
            </label>
            <label className="field">
              Per chi
              <select name="where" defaultValue="">
                <option value="">Tutta la scuola</option>
                {data.campuses.map((p) => (
                  <option key={p.id} value={`campus:${p.id}`}>
                    Plesso {p.name}
                  </option>
                ))}
                {(directory?.classes ?? []).map((cl) => (
                  <option key={cl.id} value={`class:${cl.id}`}>
                    Classe {cl.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button type="submit" className="btn" style={{ width: 'fit-content' }}>
            Aggiungi la chiusura
          </button>
        </form>
      </Block>
      {cancelling ? (
        <CancelDialog
          title={`Annulla la chiusura: ${cancelling.description}`}
          hint="Quei giorni tornano di lezione; la chiusura resta nello storico."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/calendar-closures/${cancelling.id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Chiusura annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
