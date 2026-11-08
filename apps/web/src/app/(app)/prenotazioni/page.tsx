'use client';

import { CheckIcon, HourglassIcon, RepeatIcon } from '@phosphor-icons/react';
import {
  BookedResourceSchema,
  NamedSchema,
  type PendingBooking,
  PendingBookingSchema,
  RESOURCE_KINDS,
  type ResourceBooking,
  ResourceBookingSchema,
  ResourceSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField, TimeField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Stepper } from '@/components/ui';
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
import { BookingSettingsBlock } from './booking-settings-block';

/**
 * Rooms, labs, the gym and devices: the week of bookings of each, and a booking in two fields,
 * also every week up to a date. Two bookings that overlap, or a lab used by a lesson of the
 * timetable, are refused by the API. A resource may need approval: its bookings wait, and who the
 * school chose approves them here. The rules are the school's (block for the presidenza).
 */
export default function BookingsPage() {
  const { call, can, me, myClasses } = useSession();
  const toast = useToast();
  const [resourceId, setResourceId] = useState('');
  const [week, setWeek] = useState(mondayOf(todayIso()));
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<ResourceBooking | null>(null);
  const [rejecting, setRejecting] = useState<PendingBooking | null>(null);
  const [weekly, setWeekly] = useState(false);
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
  // Who approves is the school's choice: a 403 here only means it is someone else.
  const pending = useLoad(
    async () =>
      can.office
        ? call('/resource-bookings/pending', { schema: z.array(PendingBookingSchema) }).catch(
            () => null,
          )
        : null,
    [call, can.office],
  );
  const reloadAll = () => {
    void bookings.reload();
    void pending.reload();
  };

  async function approve(b: PendingBooking) {
    if (
      await toast.run(
        () => call(`/resource-bookings/${b.id}/approve`, { method: 'POST', body: {} }),
        'Prenotazione approvata',
      )
    )
      reloadAll();
  }

  async function setApproval(needsApproval: boolean) {
    if (
      await toast.run(
        () =>
          call(`/resources/${resourceId}/approval`, { method: 'POST', body: { needsApproval } }),
        needsApproval ? 'Le prenotazioni ora vanno approvate' : 'Prenotazioni senza approvazione',
      )
    )
      void resources.reload();
  }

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
              <SelectField
                label="Risorsa"
                value={resourceId}
                onChange={setResourceId}
                options={live.map(
                  (r) =>
                    [
                      r.id,
                      `${r.name} (${RESOURCE_KIND_LABELS[r.kind]}${r.capacity ? `, ${r.capacity} posti` : ''})`,
                    ] as const,
                )}
              />
              {resource && can.office ? (
                <Checkbox
                  key={`${resource.id}-${resource.needsApproval}`}
                  defaultChecked={resource.needsApproval}
                  onChange={(checked) => void setApproval(checked)}
                >
                  Le prenotazioni di questa risorsa vanno approvate
                </Checkbox>
              ) : resource?.needsApproval ? (
                <p className="label">
                  <HourglassIcon size={14} aria-hidden="true" /> Le prenotazioni di questa risorsa
                  restano in attesa finché la scuola non le approva.
                </p>
              ) : null}
              <form
                className="form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  const date = String(f.get('date'));
                  const at = (t: string) => `${date}T${t}:00${romeOffset(date)}`;
                  const classGroupId = String(f.get('classGroupId') ?? '');
                  const until = String(f.get('until') ?? '');
                  const result = await toast.run(
                    () =>
                      call(`/resources/${resourceId}/bookings`, {
                        method: 'POST',
                        schema: BookedResourceSchema,
                        body: {
                          startsAt: at(String(f.get('from'))),
                          endsAt: at(String(f.get('to'))),
                          purpose: String(f.get('purpose')).trim(),
                          ...(classGroupId ? { classGroupId } : {}),
                          ...(weekly && until ? { repeat: { every: 'week', until } } : {}),
                        },
                      }),
                    resource?.needsApproval ? 'Prenotato: in attesa di approvazione' : 'Prenotato',
                  );
                  if (result) {
                    form.reset();
                    setWeekly(false);
                    setWeek(mondayOf(date));
                    reloadAll();
                  }
                }}
              >
                <DateField
                  label="Giorno"
                  name="date"
                  required
                  defaultValue={todayIso()}
                  min={todayIso()}
                />
                <div className="form-row">
                  <TimeField label="Dalle" name="from" required defaultValue="10:10" />
                  <TimeField label="Alle" name="to" required defaultValue="11:10" />
                </div>
                <Checkbox checked={weekly} onChange={setWeekly}>
                  Ogni settimana, stesso giorno e stessa ora
                </Checkbox>
                {weekly ? (
                  <DateField
                    label="Fino al"
                    name="until"
                    required
                    min={todayIso()}
                    hint="Si prenotano tutte le settimane o nessuna, se una è già occupata"
                  />
                ) : null}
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
                <SelectField
                  label="Classe (facoltativa)"
                  name="classGroupId"
                  defaultValue=""
                  options={[['', '–'], ...myClasses.map((c) => [c.id, c.name] as const)]}
                />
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
              <Stepper
                unit="Settimana"
                current="Questa settimana"
                onPrevious={() => setWeek(addDays(week, -7))}
                onCurrent={() => setWeek(mondayOf(todayIso()))}
                onNext={() => setWeek(addDays(week, 7))}
              />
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
                                <small>
                                  {b.bookedByName}
                                  {b.seriesId ? ', ogni settimana' : ''}
                                </small>
                              </div>
                              {b.seriesId ? (
                                <RepeatIcon size={16} aria-label="Ogni settimana" />
                              ) : null}
                              {b.status === 'pending' ? (
                                <span className="tag amber">In attesa di approvazione</span>
                              ) : null}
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
          {pending.data && pending.data.length > 0 ? (
            <Block
              className="wide"
              title="Da approvare"
              hint="Prenotazioni delle risorse che la scuola vuole approvare prima"
            >
              <ul className="plain todo-list">
                {pending.data.map((b) => (
                  <li key={b.id} className="todo">
                    <HourglassIcon size={20} aria-hidden="true" />
                    <div className="what">
                      <strong>
                        {b.resourceName}, {longDate(dateOfInstant(b.startsAt))}{' '}
                        {clockOf(b.startsAt)}–{clockOf(b.endsAt)}
                      </strong>
                      <small>
                        {b.purpose}, {b.bookedByName}
                      </small>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn small accent"
                        onClick={() => void approve(b)}
                      >
                        <CheckIcon size={14} aria-hidden="true" /> Approva
                      </button>
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Rifiuta la prenotazione di ${b.bookedByName}: ${b.resourceName}`}
                        onClick={() => setRejecting(b)}
                      >
                        Rifiuta
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </Block>
          ) : null}
          {can.office ? <BookingSettingsBlock /> : null}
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
      {rejecting ? (
        <CancelDialog
          title="Rifiuta la prenotazione"
          hint="Chi ha prenotato vede il motivo; l’orario torna libero."
          confirm="Rifiuta la prenotazione"
          onClose={() => setRejecting(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/resource-bookings/${rejecting.id}/reject`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Prenotazione rifiutata',
              )
            ) {
              setRejecting(null);
              reloadAll();
            }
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
          const needsApproval = f.get('needsApproval') === 'on';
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
                    needsApproval,
                  },
                }),
              'Risorsa aggiunta',
            )
          )
            onDone();
        }}
      >
        <div className="form-row">
          <SelectField
            label="Tipo"
            name="kind"
            defaultValue={RESOURCE_KINDS[0]}
            options={RESOURCE_KINDS.map((k) => [k, RESOURCE_KIND_LABELS[k] ?? k] as const)}
          />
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
          <SelectField
            label="Plesso (facoltativo)"
            name="campusId"
            defaultValue=""
            options={[['', '–'], ...(campuses ?? []).map((c) => [c.id, c.name] as const)]}
          />
          <label className="field">
            Posti (facoltativo)
            <input type="number" name="capacity" min={1} max={1000} />
          </label>
        </div>
        <Checkbox name="needsApproval">Le prenotazioni vanno approvate</Checkbox>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Aggiungi
        </button>
      </form>
    </Dialog>
  );
}
