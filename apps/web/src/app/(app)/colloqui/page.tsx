'use client';

import { VideoCameraIcon } from '@phosphor-icons/react';
import { TeacherMeetingSlotSchema } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { BookForFamilyDialog, DayMeetingsBlock } from '@/components/family-acts';
import { DateField, TimeField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  addDays,
  capitalize,
  clockOf,
  dateOfInstant,
  longDate,
  minutesOfClock,
  romeOffset,
  stepSchoolDay,
  todayIso,
} from '@/lib/format';

/** The teacher's meeting hours: publish slots, see who booked, cancel with a reason. */
export default function MeetingsPage() {
  const { call } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [cancel, setCancel] = useState<{ path: string; title: string } | null>(null);
  const [booking, setBooking] = useState(false);
  const [dayKey, setDayKey] = useState(0);
  const { data, error, reload } = useLoad(
    () =>
      call(`/me/meeting-slots?from=${today}&to=${addDays(today, 60)}`, {
        schema: z.array(TeacherMeetingSlotSchema),
      }),
    [call, today],
  );

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const date = String(f.get('date'));
    const start = minutesOfClock(String(f.get('start')));
    const duration = Number(f.get('duration'));
    const count = Number(f.get('count'));
    const onlineUrl = String(f.get('onlineUrl') ?? '').trim();
    const offset = romeOffset(date);
    const clock = (m: number) =>
      `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const ok = await toast.run(
      async () => {
        for (let i = 0; i < count; i++)
          await call('/meeting-slots', {
            method: 'POST',
            body: {
              startsAt: `${date}T${clock(start + i * duration)}:00${offset}`,
              durationMinutes: duration,
              capacity: Number(f.get('capacity')),
              location: String(f.get('location') ?? '').trim(),
              ...(onlineUrl ? { onlineUrl } : {}),
            },
          });
      },
      count === 1 ? 'Colloquio pubblicato' : `${count} colloqui pubblicati`,
    );
    if (ok) void reload();
  }

  const slots = (data ?? []).filter((s) => !s.cancellation);
  const days = [...new Set(slots.map((s) => dateOfInstant(s.startsAt)))].sort();
  const booked = slots.reduce((n, s) => n + s.bookings.filter((b) => !b.cancellation).length, 0);
  const capacity = slots.reduce((n, s) => n + s.capacity, 0);

  return (
    <>
      <PageHead
        title="Colloqui"
        subtitle="Pubblichi i tuoi orari; le famiglie prenotano dal registro, o prenoti tu per una richiesta sul diario."
        aside={
          data ? (
            <div className="actions">
              <div className="stats">
                <Stat label="Prenotati" value={booked} of={capacity} />
                <Stat label="Giorni" value={days.length} />
              </div>
              <button type="button" className="btn small line" onClick={() => setBooking(true)}>
                Prenota per una famiglia
              </button>
            </div>
          ) : null
        }
      />
      <div className="cols">
        <div className="wide">
          {error ? <ErrorNote error={error} retry={reload} /> : null}
          {!data ? (
            <Loading />
          ) : days.length === 0 ? (
            <Empty title="Nessun colloquio nei prossimi due mesi.">
              Pubblica i tuoi orari con il modulo qui accanto.
            </Empty>
          ) : (
            days.map((d) => (
              <Block key={d} title={capitalize(longDate(d))}>
                <ul className="plain todo-list">
                  {slots
                    .filter((s) => dateOfInstant(s.startsAt) === d)
                    .map((s) => {
                      const live = s.bookings.filter((b) => !b.cancellation);
                      return (
                        <li key={s.id} className="todo">
                          <strong className="num" style={{ width: 52 }}>
                            {clockOf(s.startsAt)}
                          </strong>
                          <div className="what">
                            {live.length === 0 ? (
                              <span className="muted">Libero</span>
                            ) : (
                              live.map((b) => (
                                <div
                                  key={b.id}
                                  className="actions"
                                  style={{ justifyContent: 'space-between' }}
                                >
                                  <span>
                                    {b.guardianName}, per {b.studentName}
                                    {b.bookedByName ? (
                                      <small className="muted">
                                        {' '}
                                        (prenotato da {b.bookedByName})
                                      </small>
                                    ) : null}
                                    {b.heldAt ? (
                                      <span className="tag green" style={{ marginLeft: 6 }}>
                                        Avvenuto
                                      </span>
                                    ) : null}
                                  </span>
                                  <button
                                    type="button"
                                    className="btn small ghost"
                                    onClick={() =>
                                      setCancel({
                                        path: `/meeting-bookings/${b.id}/cancel`,
                                        title: `Annulla la prenotazione di ${b.guardianName}`,
                                      })
                                    }
                                  >
                                    Annulla prenotazione
                                  </button>
                                </div>
                              ))
                            )}
                            <small>
                              {s.durationMinutes} minuti{s.location ? `, ${s.location}` : ''}
                            </small>
                            {s.onlineUrl ? (
                              <small>
                                <VideoCameraIcon aria-hidden="true" /> Online:{' '}
                                <a href={s.onlineUrl} target="_blank" rel="noopener noreferrer">
                                  apri il collegamento
                                </a>
                              </small>
                            ) : null}
                          </div>
                          <span className={`tag${live.length >= s.capacity ? ' accent' : ''}`}>
                            {live.length} / {s.capacity}
                          </span>
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() =>
                              setCancel({
                                path: `/meeting-slots/${s.id}/cancel`,
                                title: `Annulla il colloquio delle ${clockOf(s.startsAt)}`,
                              })
                            }
                          >
                            Annulla
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </Block>
            ))
          )}
        </div>
        <div>
          <DayMeetingsBlock key={dayKey} />
          <Block title="Pubblica orari">
            <form className="form" style={{ marginTop: 12 }} onSubmit={publish}>
              <div className="form-row">
                <DateField
                  label="Giorno"
                  name="date"
                  required
                  min={today}
                  defaultValue={stepSchoolDay(today, 1)}
                />
                <TimeField label="Dalle" name="start" required defaultValue="12:10" />
              </div>
              <div className="form-row">
                <label className="field">
                  Colloqui
                  <input type="number" name="count" min={1} max={12} defaultValue={6} required />
                </label>
                <label className="field">
                  Minuti l’uno
                  <input
                    type="number"
                    name="duration"
                    min={5}
                    max={240}
                    defaultValue={10}
                    required
                  />
                </label>
                <label className="field">
                  Famiglie per colloquio
                  <input type="number" name="capacity" min={1} max={50} defaultValue={1} required />
                </label>
              </div>
              <label className="field">
                Dove
                <input name="location" maxLength={200} placeholder="Aula colloqui" />
              </label>
              <label className="field">
                Collegamento per il colloquio online
                <input
                  type="url"
                  name="onlineUrl"
                  maxLength={500}
                  pattern="https://.+"
                  placeholder="https://…"
                  aria-describedby="online-url-hint"
                />
              </label>
              <p className="label" id="online-url-hint">
                Facoltativo, solo indirizzi https. Lo vedono soltanto le famiglie che prenotano.
              </p>
              <button type="submit" className="btn accent">
                Pubblica
              </button>
              <p className="label">
                Le famiglie degli studenti delle tue classi vedono subito i posti liberi.
              </p>
            </form>
          </Block>
        </div>
      </div>
      {booking ? (
        <BookForFamilyDialog
          onClose={() => setBooking(false)}
          onDone={() => {
            void reload();
            setDayKey((k) => k + 1);
          }}
        />
      ) : null}
      {cancel ? (
        <CancelDialog
          title={cancel.title}
          hint="La famiglia vede l’annullamento con il motivo."
          onClose={() => setCancel(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(cancel.path, { method: 'POST', body: { reason } }),
                'Annullato',
              )
            ) {
              setCancel(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
