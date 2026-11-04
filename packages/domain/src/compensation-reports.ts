/**
 * The report of the activities done under an accepted appointment (rendiconto) and its
 * settlement: the person declares the hours done (or the activity, for a lump sum), the principal
 * verifies it and approves an amount never above what is due, the DSGA records the payment.
 */
import type { CompensationBasis } from './vocabulary';

/**
 * What is due for an appointment: the hours done at its rate, never more than the hours
 * appointed; the lump sum when the activity was done.
 */
export function amountDue(input: {
  basis: CompensationBasis;
  hours: number | null;
  hourlyRateCents: number | null;
  amountCents: number;
  hoursDone: number | null;
}): number {
  if (input.basis === 'lump_sum') return input.amountCents;
  const hours = Math.min(input.hoursDone ?? 0, input.hours ?? 0);
  return hours * (input.hourlyRateCents ?? 0);
}

export type ReportProblem = 'hours_required' | 'hours_not_allowed' | 'not_accepted' | 'not_started';

/** Whether the person may report on the appointment: accepted, begun, hours only when paid by the hour. */
export function reportProblem(input: {
  status: 'issued' | 'accepted' | 'declined';
  cancelled: boolean;
  startsOn: string;
  today: string;
  basis: CompensationBasis;
  hoursDone: number | null;
}): ReportProblem | null {
  if (input.cancelled || input.status !== 'accepted') return 'not_accepted';
  if (input.today < input.startsOn) return 'not_started';
  if (input.basis === 'hourly' && (input.hoursDone === null || input.hoursDone < 0))
    return 'hours_required';
  if (input.basis === 'lump_sum' && input.hoursDone !== null) return 'hours_not_allowed';
  return null;
}

export const REPORT_STATES = ['submitted', 'approved', 'rejected', 'paid'] as const;
export type ReportState = (typeof REPORT_STATES)[number];

/** Where a report stands, from its columns. */
export function reportState(r: {
  reviewedAt: Date | string | null;
  approvedCents: number | null;
  paidOn: string | null;
}): ReportState {
  if (r.paidOn) return 'paid';
  if (!r.reviewedAt) return 'submitted';
  return r.approvedCents === null ? 'rejected' : 'approved';
}
