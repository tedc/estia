'use client';

import {
  NamedSchema,
  RESOURCE_KINDS,
  type ResourceBooking,
  ResourceBookingSchema,
  ResourceSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  addDays,
  capitalize,
  clockOf,
  dateOfInstant,
  longDate,
  mondayOf,
  RESOURCE_KIND_LABELS,
  romeOffset,
  todayIso,
} from '@/lib/format';

/**
 * Rooms, labs, the gym and devices: the week of bookings of each, and a booking in two fields.
 * Two bookings that overlap are refused by the database, and the API says so.
 */
export default function BookingsPage() {
  const { call, can, me, myClasses } = useSession();
  const toast = useToast();
  const [resourceId, setResourceId] = useState('');
  const [week, setWeek] = useState(mondayOf(todayIso()));
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<ResourceBooking | null>(null);
  const resources = useLoad(() => call('/resources', { schema: z.array(ResourceSchema) }), [call]);
  const live = (resources.data ?? []).filter((r) => !r.cancellation);
  useEffect(() => {
    if (!resourceId && live[0]) setResourceId(live[0].id);
  }, [resourceId, live]);
  const bookings = useLoad(async () => {
    if (!resourceId) return [];
    const from = `${week}T00:00:00${romeOffset(week)}`;
    const end = addDays(week, 7);
    const to = `${end}T00:00:00${romeOffset(end)}`;
    return call(
      `/resources/${resourceId}/bookings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { schema: z.array(ResourceBookingSchema) },
    );
  }, [call, resourceId, week]);

  if (resources.error) return <ErrorNote error={resources.error} retry={resources.reload} />;
  if (!resources.data) return <Loading />;
  const days = Array.from({ length: 6 }, (_, i) => addDays(week, i));
  const resource = live.find((r) => r.id === resourceId);

  return (
    <>
      <PageHead
        title="Prenotazioni"
        subtitle="Aule, laboratori, palestra e dispositivi"
        aside={
          can.office ? (
            <button type="button" className="btn line" onClick={() => setCreating(true)}>
              Nuova risorsa
            </button>
          ) : null
        }
      />
      {live.length === 0 ? (
        <Empty title="Nessuna risorsa da prenotare.">
          {can.office
            ? 'Aggiungi aule, laboratori e dispositivi con «Nuova risorsa».'
            : 'La segreteria aggiunge le aule e i laboratori prenotabili.'}
        </Empty>
      ) : (
        <div className="cols">
          <Block title="Che cosa prenoti">
            <div className="stack" style={{ marginTop: 12 }}>
              <label className="field">
                Risorsa
                <select value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
                  {live.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({RESOURCE_KIND_LABELS[r.kind]}
                      {r.capacity ? `, ${r.capacity} posti` : ''})
                    </option>
                  ))}
                </select>
              </label>
              <form
                className="form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  const date = String(f.get('date'));
                  const at = (t: string) => `${date}T${t}:00${romeOffset(date)}`;
                  const classGroupId = String(f.get('classGroupId') ?? '');
                  if (
                    await toast.run(
                      () =>
                        call(`/resources/${resourceId}/bookings`, {
                          method: 'POST',
                          body: {
                            startsAt: at(String(f.get('from'))),
                            endsAt: at(String(f.get('to'))),
                            purpose: String(f.get('purpose')).trim(),
                            ...(classGroupId ? { classGroupId } : {}),
                          },
                        }),
                      'Prenotato',
                    )
                  ) {
                    form.reset();
                    setWeek(mondayOf(date));
                    void bookings.reload();
                  }
                }}
              >
                <label className="field">
                  Giorno
                  <input
                    type="date"
                    name="date"
                    required
                    defaultValue={todayIso()}
                    min={todayIso()}
                  />
                </label>
                <div className="form-row">
                  <label className="field">
                    Dalle
                    <input type="time" name="from" required defaultValue="10:10" />
                  </label>
                  <label className="field">
                    Alle
                    <input type="time" name="to" required defaultValue="11:10" />
                  </label>
                </div>
                <label className="field">
                  Per che cosa
                  <input
                    name="purpose"
                    required
                    minLength={3}
                    maxLength={300}
                    placeholder="Esperienza di laboratorio"
                  />
                </label>
                <label className="field">
                  Classe (facoltativa)
                  <select name="classGroupId" defaultValue="">
                    <option value="">–</option>
                    {myClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
                  Prenota
                </button>
              </form>
            </div>
          </Block>
          <Block
            className="wide"
            title={resource ? `${resource.name}, settimana del ${longDate(week)}` : 'Settimana'}
            action={
              <div className="actions">
                <button
                  type="button"
                  className="btn small ghost icon"
                  aria-label="Settimana precedente"
                  onClick={() => setWeek(addDays(week, -7))}
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => setWeek(mondayOf(todayIso()))}
                >
                  Oggi
                </button>
                <button
                  type="button"
                  className="btn small ghost icon"
                  aria-label="Settimana successiva"
                  onClick={() => setWeek(addDays(week, 7))}
                >
                  ›
                </button>
              </div>
            }
          >
            {bookings.error ? <ErrorNote error={bookings.error} retry={bookings.reload} /> : null}
            {!bookings.data ? (
              <Loading />
            ) : (
              <ul className="plain" style={{ marginTop: 8 }}>
                {days.map((d) => {
                  const list = bookings.data
                    ?.filter((b) => !b.cancellation && dateOfInstant(b.startsAt) === d)
                    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
                  return (
                    <li
                      key={d}
                      style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}
                    >
                      <strong>{capitalize(longDate(d))}</strong>
                      {list && list.length > 0 ? (
                        <ul className="plain todo-list">
                          {list.map((b) => (
                            <li key={b.id} className="todo">
                              <strong className="num" style={{ width: 110 }}>
                                {clockOf(b.startsAt)}–{clockOf(b.endsAt)}
                              </strong>
                              <div className="what">
                                {b.purpose}
                                <small>{b.bookedByName}</small>
                              </div>
                              {b.bookedBy === me.user.id || can.office ? (
                                <button
                                  type="button"
                                  className="btn small ghost"
                                  aria-label={`Annulla la prenotazione delle ${clockOf(b.startsAt)}`}
                                  onClick={() => setCancelling(b)}
                                >
                                  Annulla
                                </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="label"> Libera tutto il giorno</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Block>
        </div>
      )}
      {creating ? (
        <NewResource
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            void resources.reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla la prenotazione"
          confirm="Annulla la prenotazione"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/resource-bookings/${cancelling.id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Prenotazione annullata',
              )
            ) {
              setCancelling(null);
              void bookings.reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function NewResource({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { call } = useSession();
  const toast = useToast();
  const { data: campuses } = useLoad(
    () => call('/campuses', { schema: z.array(NamedSchema) }),
    [call],
  );
  return (
    <Dialog title="Nuova risorsa" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const campusId = String(f.get('campusId') ?? '');
          const capacity = String(f.get('capacity') ?? '');
          if (
            await toast.run(
              () =>
                call('/resources', {
                  method: 'POST',
                  body: {
                    kind: String(f.get('kind')),
                    name: String(f.get('name')).trim(),
                    ...(campusId ? { campusId } : {}),
                    ...(capacity ? { capacity: Number(capacity) } : {}),
                  },
                }),
              'Risorsa aggiunta',
            )
          )
            onDone();
        }}
      >
        <div className="form-row">
          <label className="field">
            Tipo
            <select name="kind">
              {RESOURCE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {RESOURCE_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Nome
            <input
              name="name"
              required
              minLength={2}
              maxLength={200}
              placeholder="Laboratorio di chimica"
            />
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            Plesso (facoltativo)
            <select name="campusId" defaultValue="">
              <option value="">–</option>
              {(campuses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Posti (facoltativo)
            <input type="number" name="capacity" min={1} max={1000} />
          </label>
        </div>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Aggiungi
        </button>
      </form>
    </Dialog>
  );
}
