'use client';

import { type Appointment, AppointmentSchema } from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { APPOINTMENT_STATUS_LABELS, euro, formatDate, todayIso } from '@/lib/format';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Dialog, ErrorNote } from './ui';
import { useLoad } from './use-load';

export const APPOINTMENT_TONE: Record<string, string> = {
  issued: 'amber',
  accepted: 'green',
  declined: 'red',
};

/** «300,00 €, forfait» or «10 ore × 17,50 € = 175,00 €». */
export function compensationOf(
  a: Pick<Appointment, 'basis' | 'hours' | 'hourlyRateCents' | 'amountCents'>,
) {
  return a.basis === 'hourly' && a.hours !== null && a.hourlyRateCents !== null
    ? `${a.hours} ore × ${euro(a.hourlyRateCents)} = ${euro(a.amountCents)}`
    : `${euro(a.amountCents)}, forfait`;
}

/**
 * The appointments (nomine) of the person signed in: the duties, the period and the expected
 * compensation, to accept or decline by the deadline. Hidden when there are none.
 */
export function MyAppointments() {
  const { call } = useSession();
  const toast = useToast();
  const [declining, setDeclining] = useState<Appointment | null>(null);
  const [reason, setReason] = useState('');
  const { data, error, reload } = useLoad(
    () => call('/appointments/mine', { schema: z.array(AppointmentSchema) }),
    [call],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  const list = (data ?? []).filter((a) => !a.cancelled);
  if (list.length === 0) return null;
  const today = todayIso();
  const open = list.filter((a) => a.status === 'issued' && a.respondBy >= today).length;

  return (
    <Block title="Le mie nomine" hint={open ? `${open} da accettare` : `${list.length}`}>
      <ul className="plain todo-list">
        {list.map((a) => (
          <li key={a.id} className="todo" style={{ alignItems: 'flex-start' }}>
            <div className="what">
              {a.title}{' '}
              <span className={`tag ${APPOINTMENT_TONE[a.status] ?? ''}`}>
                {APPOINTMENT_STATUS_LABELS[a.status]}
              </span>
              <small>
                Dal {formatDate(a.startsOn)} al {formatDate(a.endsOn)} · compenso previsto{' '}
                {compensationOf(a)} (lordo dipendente) · prot. {a.protocolSignature}
              </small>
              <small style={{ whiteSpace: 'pre-line' }}>{a.duties}</small>
              {a.status === 'issued' ? (
                <small>Rispondi entro il {formatDate(a.respondBy)}.</small>
              ) : null}
              {a.declineReason ? <small>Motivo: {a.declineReason}</small> : null}
            </div>
            {a.status === 'issued' && a.respondBy >= today ? (
              <div className="actions">
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => {
                    setReason('');
                    setDeclining(a);
                  }}
                >
                  Rifiuta
                </button>
                <button
                  type="button"
                  className="btn small accent"
                  onClick={async () => {
                    if (
                      await toast.run(
                        () => call(`/appointments/${a.id}/accept`, { method: 'POST' }),
                        'Nomina accettata',
                      )
                    )
                      void reload();
                  }}
                >
                  Accetta
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {declining ? (
        <Dialog title={`Rifiuta la nomina «${declining.title}»`} onClose={() => setDeclining(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await toast.run(
                  () =>
                    call(`/appointments/${declining.id}/decline`, {
                      method: 'POST',
                      body: { reason },
                    }),
                  'Nomina rifiutata',
                )
              ) {
                setDeclining(null);
                void reload();
              }
            }}
          >
            <label className="field">
              Motivo
              <textarea
                required
                minLength={3}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <p className="label">Il dirigente legge il motivo; la risposta non si cambia.</p>
            <button type="submit" className="btn accent">
              Rifiuta la nomina
            </button>
          </form>
        </Dialog>
      ) : null}
    </Block>
  );
}
