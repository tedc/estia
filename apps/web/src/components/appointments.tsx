'use client';

import { ClipboardTextIcon } from '@phosphor-icons/react';
import {
  type Appointment,
  AppointmentSchema,
  type SuggestedReport,
  SuggestedReportSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import {
  APPOINTMENT_STATUS_LABELS,
  euro,
  formatDate,
  REPORT_HOUR_ROUNDING_LABELS,
  REPORT_STATE_LABELS,
  todayIso,
} from '@/lib/format';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Dialog, ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

export const APPOINTMENT_TONE: Record<string, string> = {
  issued: 'amber',
  accepted: 'green',
  declined: 'red',
};

export const REPORT_TONE: Record<string, string> = {
  submitted: 'amber',
  approved: 'green',
  rejected: 'red',
  paid: 'green',
};

/** The state of the report of an appointment, with the approved amount once reviewed. */
export function ReportTag({ report }: { report: NonNullable<Appointment['report']> }) {
  return (
    <span className={`tag ${REPORT_TONE[report.state] ?? ''}`}>
      {REPORT_STATE_LABELS[report.state]}
      {report.approvedCents !== null && report.state !== 'rejected'
        ? `: ${euro(report.approvedCents)}`
        : ''}
    </span>
  );
}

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
  const [reporting, setReporting] = useState<Appointment | null>(null);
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
              {a.report ? (
                <small>
                  <ReportTag report={a.report} />
                  {a.report.reviewNote ? ` ${a.report.reviewNote}` : ''}
                  {a.report.paidOn ? ` · il ${formatDate(a.report.paidOn)}` : ''}
                </small>
              ) : null}
            </div>
            {a.status === 'accepted' &&
            a.startsOn <= today &&
            (!a.report || a.report.state === 'rejected') ? (
              <button type="button" className="btn small line" onClick={() => setReporting(a)}>
                Rendiconta
              </button>
            ) : null}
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
      {reporting ? (
        <ReportDialog
          appointment={reporting}
          onClose={() => setReporting(null)}
          onDone={() => {
            setReporting(null);
            void reload();
          }}
        />
      ) : null}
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

/**
 * The report of the activities done: the hours (by the hour) and what was done, proposed from
 * what the register knows (COMP-4) and corrected by the person before sending.
 */
function ReportDialog({
  appointment: a,
  onClose,
  onDone,
}: {
  appointment: Appointment;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const { data, error, loading } = useLoad(
    () =>
      call(`/appointments/${a.id}/suggested-report`, {
        schema: SuggestedReportSchema,
      }),
    [call, a.id],
  );
  return (
    <Dialog title={`Rendiconto: ${a.title}`} onClose={onClose}>
      {loading ? (
        <Loading rows={3} text="Cerco le ore che il registro conosce" />
      ) : (
        <ReportForm
          appointment={a}
          suggestion={error ? null : (data ?? null)}
          suggestionFailed={Boolean(error)}
          onDone={onDone}
        />
      )}
    </Dialog>
  );
}

function ReportForm({
  appointment: a,
  suggestion,
  suggestionFailed,
  onDone,
}: {
  appointment: Appointment;
  suggestion: SuggestedReport | null;
  suggestionFailed: boolean;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const known = suggestion !== null && suggestion.lines.length > 0;
  const [hours, setHours] = useState(
    known && suggestion.hours !== null ? String(suggestion.hours) : a.hours ? String(a.hours) : '',
  );
  const [activities, setActivities] = useState(known ? suggestion.activities : '');
  const hourly = a.basis === 'hourly';
  return (
    <>
      {known ? (
        <div className="callout" role="status">
          <p style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0 }}>
            <ClipboardTextIcon size={18} aria-hidden="true" />
            <strong>
              Dal registro, dal {formatDate(suggestion.from)} al {formatDate(suggestion.to)}
              {suggestion.hours !== null ? `: ${suggestion.hours} ore` : ''}
            </strong>
          </p>
          <ul className="plain">
            {suggestion.lines.map((l) => (
              <li key={`${l.source}-${l.label}`}>
                {l.label}: {l.dates.map(formatDate).join(', ')}
              </li>
            ))}
          </ul>
          <small>
            {REPORT_HOUR_ROUNDING_LABELS[suggestion.hourRounding] ?? suggestion.hourRounding}, come
            ha scelto la scuola. Controlla e correggi prima di inviare.
          </small>
          {suggestion.overAppointed ? (
            <p className="label">
              Le ore superano quelle della nomina: si pagano al massimo quelle.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="label">
          {suggestionFailed
            ? 'Non riesco a leggere le ore dal registro: scrivile tu.'
            : suggestion && suggestion.sources.length > 0
              ? 'Il registro non conosce attività di questa nomina nel periodo: scrivile tu.'
              : 'Per questa voce il registro non propone le ore: scrivi tu le attività.'}
        </p>
      )}
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await toast.run(
              () =>
                call(`/appointments/${a.id}/report`, {
                  method: 'POST',
                  body: { activities, ...(hourly ? { hoursDone: Number(hours) } : {}) },
                }),
              'Rendiconto inviato al dirigente',
            )
          )
            onDone();
        }}
      >
        {hourly ? (
          <label className="field">
            Ore svolte (nominate: {a.hours})
            <input
              required
              inputMode="numeric"
              pattern="[0-9]+"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </label>
        ) : null}
        <label className="field">
          Attività svolte
          <textarea
            required
            minLength={3}
            maxLength={5000}
            value={activities}
            onChange={(e) => setActivities(e.target.value)}
            placeholder="Cosa hai fatto e quando: incontri, date, prodotti"
          />
        </label>
        {a.report?.state === 'rejected' && a.report.reviewNote ? (
          <p className="callout amber">Il dirigente chiede: {a.report.reviewNote}</p>
        ) : null}
        <p className="label">
          Si pagano al massimo le ore della nomina; il dirigente verifica, poi il DSGA liquida.
        </p>
        <button type="submit" className="btn accent">
          Invia il rendiconto
        </button>
      </form>
    </>
  );
}
