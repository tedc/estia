'use client';

import { FilePdfIcon } from '@phosphor-icons/react';
import { LeaveBalanceSchema, type StaffRequest } from '@registro/contracts';
import { EMPLOYMENT_GROUP_LABELS, formatDate, formatMinutes } from '@/lib/format';
import { useSession } from './session';
import { Block, ErrorNote, Loading, Scroll } from './ui';
import { useLoad } from './use-load';

const days = (n: number) => `${n} ${n === 1 ? 'giorno' : 'giorni'}`;

/**
 * The balance of one person (PERS-4) with the counts of PERS-12: ferie, permits, the comporto of
 * the illness by kind of contract, the days with a deduction and the ferie and seniority lost.
 * One's own without `userId`; the office passes the person's id.
 */
export function StaffBalance({ userId }: { userId?: string }) {
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    () =>
      call(`/staff-requests/balance${userId ? `?userId=${userId}` : ''}`, {
        schema: LeaveBalanceSchema,
      }),
    [call, userId],
  );
  const year = data
    ? `Anno scolastico ${data.schoolYear.from.slice(0, 4)}/${data.schoolYear.to.slice(2, 4)}`
    : undefined;
  return (
    <Block title="Saldo di ferie, permessi e assenze" hint={year}>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={4} />
      ) : (
        <Scroll>
          <table className="table">
            <caption className="label" style={{ textAlign: 'left' }}>
              Rapporto: {EMPLOYMENT_GROUP_LABELS[data.absences.employmentGroup] ?? 'non indicato'}
            </caption>
            <tbody>
              <tr>
                <th scope="row">Ferie</th>
                <td className="num">
                  {data.holidayDays.remaining} su {data.holidayDays.allowed}
                  {data.absences.holidayReductionDays > 0
                    ? `, ridotte di ${days(data.absences.holidayReductionDays)} per le assenze`
                    : ''}
                </td>
              </tr>
              <tr>
                <th scope="row">Permessi per motivi personali</th>
                <td className="num">
                  {data.personalDays.remaining} su {data.personalDays.allowed}
                </td>
              </tr>
              <tr>
                <th scope="row">Permessi brevi</th>
                <td className="num">
                  {formatMinutes(data.shortPermitMinutes.remaining)} su{' '}
                  {formatMinutes(data.shortPermitMinutes.allowed)}
                </td>
              </tr>
              <tr>
                <th scope="row">Malattia nel periodo di comporto</th>
                <td className="num">
                  {data.absences.illness.days} su {data.absences.illness.protectedDays} giorni (dal{' '}
                  {formatDate(data.absences.illness.window.from)}); un altro giorno è pagato al{' '}
                  {data.absences.illness.nextDayPercent}%
                </td>
              </tr>
              <tr>
                <th scope="row">Malattia nell’anno, per retribuzione</th>
                <td className="num">
                  {data.absences.illnessDaysByPay.length === 0
                    ? 'nessun giorno'
                    : data.absences.illnessDaysByPay
                        .map((p) =>
                          p.percent === 0
                            ? `${days(p.days)} senza retribuzione`
                            : `${days(p.days)} al ${p.percent}%`,
                        )
                        .join(', ')}
                </td>
              </tr>
              <tr>
                <th scope="row">Giorni con trattenuta</th>
                <td className="num">
                  {days(data.absences.firstDaysWithheld)} all’inizio di una malattia;{' '}
                  {days(data.absences.unpaidDays)} senza retribuzione
                </td>
              </tr>
              <tr>
                <th scope="row">Non utili per l’anzianità</th>
                <td className="num">{days(data.absences.seniorityReductionDays)}</td>
              </tr>
            </tbody>
          </table>
        </Scroll>
      )}
    </Block>
  );
}

/** Downloads the decree of an absence, when the office issued it. */
export function DecreeButton({ request }: { request: StaffRequest }) {
  const { download } = useSession();
  if (!request.decreeId) return null;
  return (
    <button
      type="button"
      className="btn small line"
      aria-label={`Scarica il decreto ${request.decreeProtocolSignature ?? ''}`}
      onClick={() => void download(`/staff-requests/${request.id}/decree/pdf`, 'decreto.pdf')}
    >
      <FilePdfIcon aria-hidden /> Decreto
    </button>
  );
}
