'use client';

import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import {
  StaffAttendanceMonthSchema,
  type StaffRestRequest,
  StaffRestRequestSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { DateField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ATTENDANCE_DAY_LABELS,
  formatDate,
  formatMinutes,
  formatSignedMinutes,
  monthLabel,
  previousMonth,
  REST_REQUEST_STATUS_LABELS,
  shortDate,
  todayIso,
} from '@/lib/format';

const REST_TONE: Record<string, string> = { pending: 'amber', approved: 'green', rejected: 'red' };

/**
 * The person's own presence (PERS-13): the summary of the month as the register computes it, the
 * hour bank, and rest (riposo compensativo) asked from the overtime credit.
 */
export function MyAttendanceBlock() {
  const { call, me } = useSession();
  const toast = useToast();
  const current = todayIso().slice(0, 7);
  const [month, setMonth] = useState(current);
  const [withdrawing, setWithdrawing] = useState<StaffRestRequest | null>(null);
  const { data, error, reload } = useLoad(
    async () => ({
      month: await call(`/staff-attendance/months/${month}/people/${me.user.id}`, {
        schema: StaffAttendanceMonthSchema,
      }),
      rest: await call('/staff-attendance/rest-requests/mine', {
        schema: z.array(StaffRestRequestSchema),
      }),
    }),
    [call, month, me.user.id],
  );

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={3} />;
  const m = data.month;
  const credit = Math.max(0, -m.hourBankBalance);
  const days = m.days.filter((d) => d.status !== 'off' && d.status !== 'future');

  return (
    <>
      <Block
        title="Le mie presenze"
        hint={m.closing ? 'Mese chiuso dalla segreteria' : undefined}
        action={
          <fieldset className="actions">
            <legend className="sr-only">Mese</legend>
            <button
              type="button"
              className="btn line small"
              aria-label="Mese precedente"
              onClick={() => setMonth(previousMonth(month))}
            >
              <CaretLeftIcon aria-hidden="true" />
            </button>
            <strong>{monthLabel(month)}</strong>
            <button
              type="button"
              className="btn line small"
              aria-label="Mese successivo"
              disabled={month >= current}
              onClick={() => {
                const [y, mm] = month.split('-').map(Number) as [number, number];
                setMonth(mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`);
              }}
            >
              <CaretRightIcon aria-hidden="true" />
            </button>
          </fieldset>
        }
      >
        {!m.scheduled ? (
          <Empty title="Nessun orario di servizio in questo mese.">
            Lo definisce il DSGA in «Presenze del personale»; poi qui vedi il riepilogo del mese.
          </Empty>
        ) : (
          <>
            <div className="stats" style={{ marginTop: 12 }}>
              <Stat label="Dovute" value={formatMinutes(m.totals.expectedMinutes)} />
              <Stat label="Lavorate" value={formatMinutes(m.totals.workedMinutes)} />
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
              <Stat label="Banca delle ore" value={formatSignedMinutes(m.hourBankBalance)} />
            </div>
            <p className="label">
              Banca delle ore: + sono minuti da recuperare, − è il credito di straordinario. Il mese
              entra nella banca quando la segreteria lo chiude.
            </p>
            {days.length > 0 ? (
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
                        <td>{ATTENDANCE_DAY_LABELS[d.status] ?? d.status}</td>
                        <td className="num">
                          {d.punches
                            .map((p) => `${p.time} ${p.direction === 'in' ? 'E' : 'U'}`)
                            .join(', ') || '–'}
                        </td>
                        <td className="r num">{formatMinutes(d.workedMinutes)}</td>
                        <td className="r num">
                          {d.owedMinutes ? formatMinutes(d.owedMinutes) : '–'}
                        </td>
                        <td className="r num">
                          {d.overtimeMinutes ? formatMinutes(d.overtimeMinutes) : '–'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            ) : null}
          </>
        )}
      </Block>

      <div className="cols">
        <Block title="Chiedi un riposo compensativo" hint={`Credito: ${formatMinutes(credit)}`}>
          {credit === 0 ? (
            <Empty title="Nessun credito di straordinario.">
              Il credito arriva quando la segreteria chiude un mese con dello straordinario.
            </Empty>
          ) : (
            <form
              className="form"
              style={{ marginTop: 12 }}
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = new FormData(form);
                const note = String(f.get('note') ?? '').trim();
                const ok = await toast.run(
                  () =>
                    call('/staff-attendance/rest-requests', {
                      method: 'POST',
                      body: {
                        date: String(f.get('date')),
                        minutes: Number(f.get('minutes')),
                        ...(note ? { note } : {}),
                      },
                    }),
                  'Richiesta inviata',
                );
                if (ok) {
                  form.reset();
                  void reload();
                }
              }}
            >
              <div className="form-row">
                <DateField label="Giorno" name="date" required defaultValue={todayIso()} />
                <label className="field">
                  Minuti
                  <input type="number" name="minutes" min={1} max={credit} required />
                </label>
              </div>
              <label className="field">
                Nota (facoltativa)
                <input name="note" maxLength={500} />
              </label>
              <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
                Chiedi il riposo
              </button>
            </form>
          )}
        </Block>
        <Block title="I miei riposi" hint={`${data.rest.length}`}>
          {data.rest.length === 0 ? (
            <Empty title="Nessuna richiesta.">Le richieste di riposo compaiono qui.</Empty>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Giorno</th>
                    <th scope="col" className="r">
                      Durata
                    </th>
                    <th scope="col">Stato</th>
                    <th scope="col" className="r">
                      Azioni
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.rest.map((r) => (
                    <tr key={r.id}>
                      <th scope="row" className="num">
                        {formatDate(r.date)}
                      </th>
                      <td className="r num">{formatMinutes(r.minutes)}</td>
                      <td>
                        {r.cancellation ? (
                          <span className="tag">Ritirata</span>
                        ) : (
                          <span className={`tag ${REST_TONE[r.status] ?? ''}`}>
                            {REST_REQUEST_STATUS_LABELS[r.status] ?? r.status}
                          </span>
                        )}
                        {r.decisionReason ? <div className="label">{r.decisionReason}</div> : null}
                      </td>
                      <td className="r">
                        {r.status === 'pending' && !r.cancellation ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Ritira il riposo del ${formatDate(r.date)}`}
                            onClick={() => setWithdrawing(r)}
                          >
                            Ritira
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </Block>
      </div>
      {withdrawing ? (
        <CancelDialog
          title={`Ritira il riposo del ${formatDate(withdrawing.date)}`}
          confirm="Ritira"
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/staff-attendance/rest-requests/${withdrawing.id}/withdraw`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Richiesta ritirata',
              )
            ) {
              setWithdrawing(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
