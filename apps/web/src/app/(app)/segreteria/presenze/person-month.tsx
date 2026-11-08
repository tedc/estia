'use client';

import {
  type StaffAttendanceMonth,
  StaffAttendanceMonthSchema,
  StaffScheduleSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField, TimeField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ATTENDANCE_DAY_LABELS,
  CLOCK_DIRECTION_LABELS,
  CLOCK_SOURCE_LABELS,
  formatDate,
  formatMinutes,
  formatSignedMinutes,
  monthLabel,
  SCHEDULE_KIND_LABELS,
  shortDate,
  todayIso,
  WEEKDAYS,
} from '@/lib/format';

const DAY_TONE: Record<string, string> = {
  worked: 'green',
  absent: 'ink',
  closed: 'amber',
  missing: 'red',
  unpaired: 'red',
};

type Cancelling =
  | { what: 'schedule' | 'clock-in'; id: string; title: string }
  | { what: 'closing'; id: string; title: string };

/** The service timetable of a person, the days of the month and its closing into the hour bank. */
export function PersonMonth({
  userId,
  month,
  onChanged,
}: {
  userId: string;
  month: string;
  onChanged: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [cancelling, setCancelling] = useState<Cancelling | null>(null);
  const { data, error, reload } = useLoad(
    async () => ({
      month: await call(`/staff-attendance/months/${month}/people/${userId}`, {
        schema: StaffAttendanceMonthSchema,
      }),
      schedules: await call(`/staff-attendance/people/${userId}/schedules`, {
        schema: z.array(StaffScheduleSchema),
      }),
    }),
    [call, userId, month],
  );

  async function write(path: string, body: unknown, done: string, form?: HTMLFormElement) {
    const ok = await toast.run(() => call(path, { method: 'POST', body }), done);
    if (ok) {
      form?.reset();
      setCancelling(null);
      void reload();
      onChanged();
    }
    return ok;
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const m = data.month;
  const schedules = data.schedules.filter((s) => !s.cancellation);
  const closed = m.closing !== null;
  const sources =
    m.recording === 'digital' ? (['manual'] as const) : (['sheet', 'manual'] as const);

  return (
    <>
      <Block
        title={`${m.userName}, ${monthLabel(month)}`}
        hint={closed ? 'Mese chiuso nella banca delle ore' : undefined}
        action={
          closed && m.closing ? (
            <button
              type="button"
              className="btn small line"
              onClick={() =>
                m.closing &&
                setCancelling({
                  what: 'closing',
                  id: m.closing.id,
                  title: `Riapri ${monthLabel(month)} di ${m.userName}`,
                })
              }
            >
              Riapri il mese
            </button>
          ) : m.scheduled ? (
            <button
              type="button"
              className="btn small accent"
              onClick={() =>
                void write(
                  '/staff-attendance/closings',
                  { userId, month },
                  'Mese chiuso: ritardi e straordinari nella banca delle ore',
                )
              }
            >
              Chiudi il mese
            </button>
          ) : null
        }
      >
        <div className="stats" style={{ marginTop: 12 }}>
          <Stat label="Dovute" value={formatMinutes(m.totals.expectedMinutes)} />
          <Stat label="Lavorate" value={formatMinutes(m.totals.workedMinutes)} />
          <Stat
            label="Ritardi"
            value={formatMinutes(m.totals.lateMinutes)}
            tone={m.totals.lateMinutes ? 'amber' : undefined}
          />
          <Stat
            label="Da recuperare"
            value={formatMinutes(m.totals.owedMinutes)}
            tone={m.totals.owedMinutes ? 'red' : undefined}
          />
          <Stat
            label="Straordinario"
            value={formatMinutes(m.totals.overtimeMinutes)}
            tone={m.totals.overtimeMinutes ? 'green' : undefined}
          />
          <Stat
            label="Da correggere"
            value={m.totals.anomalies}
            tone={m.totals.anomalies ? 'red' : undefined}
          />
          <Stat label="Banca delle ore" value={formatSignedMinutes(m.hourBankBalance)} />
        </div>
      </Block>

      <div className="cols">
        <Block title="Orario di servizio" hint="Turni e rientri, per giorno della settimana">
          {schedules.length === 0 ? (
            <Empty title="Nessun orario di servizio.">
              Aggiungi qui sotto il turno della mattina e gli eventuali rientri.
            </Empty>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Giorno</th>
                    <th scope="col">Che cosa</th>
                    <th scope="col">Orario</th>
                    <th scope="col">In vigore</th>
                    <th scope="col" className="r">
                      Azioni
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map((s) => (
                    <tr key={s.id}>
                      <th scope="row">{WEEKDAYS[s.weekday]}</th>
                      <td>{SCHEDULE_KIND_LABELS[s.kind] ?? s.kind}</td>
                      <td className="num">
                        {s.startsAt}–{s.endsAt}
                      </td>
                      <td className="num">
                        dal {formatDate(s.validFrom)}
                        {s.validTo ? ` al ${formatDate(s.validTo)}` : ''}
                      </td>
                      <td className="r">
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Annulla ${SCHEDULE_KIND_LABELS[s.kind]?.toLowerCase()} di ${WEEKDAYS[s.weekday]}`}
                          onClick={() =>
                            setCancelling({
                              what: 'schedule',
                              id: s.id,
                              title: `Annulla ${SCHEDULE_KIND_LABELS[s.kind]?.toLowerCase()} di ${WEEKDAYS[s.weekday]?.toLowerCase()}`,
                            })
                          }
                        >
                          Annulla
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const validTo = String(f.get('validTo') ?? '');
              void write(
                '/staff-attendance/schedules',
                {
                  userId,
                  weekday: Number(f.get('weekday')),
                  kind: String(f.get('kind')),
                  startsAt: String(f.get('startsAt')),
                  endsAt: String(f.get('endsAt')),
                  validFrom: String(f.get('validFrom')),
                  ...(validTo ? { validTo } : {}),
                },
                'Orario salvato',
                form,
              );
            }}
          >
            <div className="form-row">
              <SelectField
                label="Giorno"
                name="weekday"
                options={[1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), WEEKDAYS[d] ?? ''] as const)}
              />
              <SelectField
                label="Che cosa"
                name="kind"
                options={[
                  ['shift', 'Turno'],
                  ['return', 'Rientro pomeridiano'],
                ]}
              />
              <TimeField label="Dalle" name="startsAt" required />
              <TimeField label="Alle" name="endsAt" required />
            </div>
            <div className="form-row">
              <DateField
                label="In vigore dal"
                name="validFrom"
                defaultValue={`${month}-01`}
                required
              />
              <DateField label="Fino al (vuoto = sempre)" name="validTo" />
            </div>
            <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
              Aggiungi all’orario
            </button>
          </form>
        </Block>

        <Block
          title="Timbratura a mano"
          hint={
            m.recording === 'digital'
              ? 'Solo correzioni, con il motivo'
              : 'Dal foglio firme o una correzione'
          }
        >
          {closed ? (
            <Empty title="Il mese è chiuso.">Riaprilo per correggere le timbrature.</Empty>
          ) : (
            <ClockInForm
              userId={userId}
              month={month}
              sources={sources}
              onSave={(body, form) =>
                write('/staff-attendance/clock-ins', body, 'Timbratura registrata', form)
              }
            />
          )}
        </Block>
      </div>

      <MonthDays
        m={m}
        onCancel={(id, title) => setCancelling({ what: 'clock-in', id, title })}
        mayCancel={!closed}
      />

      {cancelling ? (
        <CancelDialog
          title={cancelling.title}
          confirm={cancelling.what === 'closing' ? 'Riapri il mese' : 'Annulla'}
          hint={
            cancelling.what === 'closing'
              ? 'I movimenti del mese nella banca delle ore si annullano; dopo le correzioni si chiude di nuovo.'
              : 'Resta nel registro, segnato come annullato con il motivo.'
          }
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const path =
              cancelling.what === 'schedule'
                ? `/staff-attendance/schedules/${cancelling.id}/cancel`
                : cancelling.what === 'clock-in'
                  ? `/staff-attendance/clock-ins/${cancelling.id}/cancel`
                  : `/staff-attendance/closings/${cancelling.id}/cancel`;
            await write(
              path,
              { reason },
              cancelling.what === 'closing' ? 'Mese riaperto' : 'Annullato',
            );
          }}
        />
      ) : null}
    </>
  );
}

function ClockInForm({
  userId,
  month,
  sources,
  onSave,
}: {
  userId: string;
  month: string;
  sources: readonly ('sheet' | 'manual')[];
  onSave: (body: unknown, form: HTMLFormElement) => Promise<boolean>;
}) {
  const [source, setSource] = useState<'sheet' | 'manual'>(sources[0] ?? 'manual');
  const today = todayIso();
  return (
    <form
      className="form"
      style={{ marginTop: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const reason = String(f.get('reason') ?? '').trim();
        void onSave(
          {
            userId,
            date: String(f.get('date')),
            time: String(f.get('time')),
            direction: String(f.get('direction')),
            source,
            ...(source === 'manual' ? { reason } : {}),
          },
          form,
        );
      }}
    >
      <div className="form-row">
        <DateField
          label="Giorno"
          name="date"
          required
          min={`${month}-01`}
          defaultValue={today.startsWith(month) ? today : `${month}-01`}
        />
        <TimeField label="Ora" name="time" required />
        <SelectField
          label="Verso"
          name="direction"
          options={[
            ['in', 'Entrata'],
            ['out', 'Uscita'],
          ]}
        />
      </div>
      <SelectField
        label="Da dove viene"
        value={source}
        onChange={setSource}
        options={sources.map((s) => [s, CLOCK_SOURCE_LABELS[s] ?? s] as const)}
      />
      {source === 'manual' ? (
        <label className="field">
          Motivo della correzione
          <input name="reason" required minLength={3} maxLength={500} />
        </label>
      ) : null}
      <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
        Registra
      </button>
    </form>
  );
}

function MonthDays({
  m,
  mayCancel,
  onCancel,
}: {
  m: StaffAttendanceMonth;
  mayCancel: boolean;
  onCancel: (id: string, title: string) => void;
}) {
  const days = m.days.filter((d) => d.status !== 'off' || d.punches.length > 0);
  return (
    <Block
      title="Giorni del mese"
      hint="Il giorno si compensa: ritardo e uscita più tardi si annullano"
    >
      {days.length === 0 ? (
        <Empty title="Nessun giorno di servizio nel mese.">
          Definisci l’orario di servizio qui sopra: i giorni compaiono con le timbrature.
        </Empty>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Giorno</th>
                <th scope="col">Stato</th>
                <th scope="col">Timbrature</th>
                <th scope="col" className="r">
                  Lavorate
                </th>
                <th scope="col" className="r">
                  Ritardo
                </th>
                <th scope="col" className="r">
                  Da recuperare
                </th>
                <th scope="col" className="r">
                  Straordinario
                </th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <th scope="row" className="num">
                    {shortDate(d.date)}
                  </th>
                  <td>
                    <span className={`tag ${DAY_TONE[d.status] ?? ''}`}>
                      {ATTENDANCE_DAY_LABELS[d.status] ?? d.status}
                    </span>
                  </td>
                  <td>
                    {d.punches.map((p) => (
                      <span key={p.id} style={{ marginRight: 8, whiteSpace: 'nowrap' }}>
                        <span className="num">{p.time}</span>{' '}
                        {CLOCK_DIRECTION_LABELS[p.direction]?.toLowerCase()}
                        <span className="label">
                          {' '}
                          ({CLOCK_SOURCE_LABELS[p.source] ?? p.source})
                        </span>
                        {mayCancel ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Annulla la timbratura delle ${p.time} del ${formatDate(d.date)}`}
                            onClick={() =>
                              onCancel(
                                p.id,
                                `Annulla la timbratura delle ${p.time} del ${formatDate(d.date)}`,
                              )
                            }
                          >
                            ×
                          </button>
                        ) : null}
                      </span>
                    ))}
                  </td>
                  <td className="r num">{formatMinutes(d.workedMinutes)}</td>
                  <td className="r num">{d.lateMinutes ? formatMinutes(d.lateMinutes) : '–'}</td>
                  <td className="r num">{d.owedMinutes ? formatMinutes(d.owedMinutes) : '–'}</td>
                  <td className="r num">
                    {d.overtimeMinutes ? formatMinutes(d.overtimeMinutes) : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
    </Block>
  );
}
