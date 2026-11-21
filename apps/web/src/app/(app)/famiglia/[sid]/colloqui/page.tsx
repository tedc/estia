'use client';

import { VideoCameraIcon } from '@phosphor-icons/react';
import { type BookableMeetingSlot, BookableMeetingSlotSchema } from '@registro/contracts';
import { focusWhenReady } from '@registro/ui/focus';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { addDays, capitalize, clockOf, dateOfInstant, longDate, todayIso } from '@/lib/format';

/** The teachers of the class and their free slots: book in one tap, cancel with a reason. */
export default function FamilyMeetingsPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [cancelling, setCancelling] = useState<BookableMeetingSlot | null>(null);
  const { data, error, reload } = useLoad(
    () =>
      call(`/students/${sid}/meeting-slots?from=${today}&to=${addDays(today, 60)}`, {
        schema: z.array(BookableMeetingSlotSchema),
      }),
    [call, sid, today],
  );

  async function book(slot: BookableMeetingSlot) {
    if (
      await toast.run(
        () =>
          call('/meeting-bookings', { method: 'POST', body: { slotId: slot.id, studentId: sid } }),
        `Prenotato con ${slot.teacherName} alle ${clockOf(slot.startsAt)}`,
      )
    ) {
      await reload();
      // The slot button is now disabled: focus moves to the booking, in «Le tue prenotazioni».
      focusWhenReady(() => document.querySelector<HTMLElement>(`li[data-booking="${slot.id}"]`));
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const mine = data.filter((s) => s.myBookingId);
  // The school may take requests on the diary or by phone only (HYB-10): no booking from here.
  const bookHere = data.every((s) => s.bookInRegister);
  const teachers = [...new Set(data.map((s) => s.teacherId))];
  return (
    <>
      <h1 className="title">Colloqui</h1>
      {bookHere ? null : (
        <p className="callout" style={{ marginTop: 12 }}>
          La scuola raccoglie le richieste di colloquio sul diario o per telefono: il docente o la
          segreteria prenotano per te e il colloquio compare qui. Puoi sempre disdirlo.
        </p>
      )}
      <Block title="Le tue prenotazioni">
        {mine.length === 0 ? (
          <p className="empty">Nessun colloquio prenotato.</p>
        ) : (
          <ul className="plain todo-list">
            {mine.map((s) => (
              <li key={s.id} className="todo" data-booking={s.id} tabIndex={-1}>
                <div className="what">
                  {s.teacherName}, {s.subjectNames.join(', ')}
                  <small>
                    {capitalize(longDate(dateOfInstant(s.startsAt)))} alle {clockOf(s.startsAt)}
                    {s.location ? `, ${s.location}` : ''}
                    {s.meetingDayId ? ', colloqui generali' : ''}
                  </small>
                  {s.onlineUrl ? (
                    <small>
                      <VideoCameraIcon aria-hidden="true" /> Colloquio online:{' '}
                      <a href={s.onlineUrl} target="_blank" rel="noopener noreferrer">
                        entra nella stanza
                      </a>
                    </small>
                  ) : null}
                </div>
                <button type="button" className="btn small ghost" onClick={() => setCancelling(s)}>
                  Disdici
                </button>
              </li>
            ))}
          </ul>
        )}
      </Block>
      {teachers.length === 0 ? (
        <Empty title="Nessun docente ha pubblicato orari di ricevimento.">
          Quando li pubblicano, li trovi qui e prenoti con un tocco.
        </Empty>
      ) : (
        teachers.map((t) => {
          const slots = data.filter((s) => s.teacherId === t);
          const first = slots[0];
          return (
            <Block
              key={t}
              title={first?.teacherName ?? 'Docente'}
              hint={first?.subjectNames.join(', ')}
            >
              <div className="chooser">
                {slots.map((s) => {
                  const full = s.booked >= s.capacity && !s.myBookingId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`btn small ${s.myBookingId ? 'accent' : 'line'}`}
                      disabled={full || Boolean(s.myBookingId) || !bookHere}
                      onClick={() => void book(s)}
                    >
                      {/* The name starts with what is seen («Lunedì 23 12:20»), for voice
                          control (WCAG 2.5.3); the rest is said after it. */}
                      {capitalize(
                        longDate(dateOfInstant(s.startsAt)).split(' ').slice(0, 2).join(' '),
                      )}{' '}
                      {clockOf(s.startsAt)}
                      {s.online ? ' online' : ''}
                      {s.myBookingId ? <span aria-hidden="true"> ✓</span> : full ? ' (pieno)' : ''}
                      <span className="sr-only">
                        {`, ${longDate(dateOfInstant(s.startsAt))}${full ? '' : s.myBookingId ? ', prenotato' : ', prenota'}`}
                      </span>
                    </button>
                  );
                })}
              </div>
              {slots.some((s) => s.online) ? (
                <p className="label" style={{ marginTop: 6 }}>
                  Per i colloqui online il collegamento compare qui appena prenoti. Se la scuola lo
                  prevede, ricevi anche un promemoria prima dell’incontro.
                </p>
              ) : null}
              {first?.location ? (
                <p className="label" style={{ marginTop: 6 }}>
                  {first.location}
                </p>
              ) : null}
            </Block>
          );
        })
      )}
      {cancelling?.myBookingId ? (
        <CancelDialog
          title={`Disdici il colloquio con ${cancelling.teacherName}`}
          hint="Il docente vede la disdetta e il posto torna libero."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/meeting-bookings/${cancelling.myBookingId}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Colloquio disdetto',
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
