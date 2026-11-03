/**
 * Appointments (nomine) of the principal on a line of the MOF budget: issued with the expected
 * compensation, then accepted or declined by the person within a deadline. Only accepted
 * appointments commit the budget; issued ones reserve their line, so a line is never promised
 * beyond its amount.
 */
import type { AppointmentStatus } from './vocabulary';

export type AppointmentIssueProblem =
  | 'dates_out_of_order'
  | 'deadline_after_end'
  | 'deadline_past'
  | 'over_line';

/**
 * What is wrong with issuing `count` appointments of `amountCents` each on a line, or null: the
 * dates in order, the deadline to answer between today and the end, and the line not promised beyond
 * its amount (appointments issued or accepted count, declined and cancelled ones do not).
 */
export function appointmentIssueProblem(input: {
  startsOn: string;
  endsOn: string;
  respondBy: string;
  today: string;
  amountCents: number;
  count: number;
  line: { amountCents: number; promisedCents: number };
}): AppointmentIssueProblem | null {
  if (input.endsOn < input.startsOn) return 'dates_out_of_order';
  if (input.respondBy < input.today) return 'deadline_past';
  if (input.respondBy > input.endsOn) return 'deadline_after_end';
  if (input.line.promisedCents + input.amountCents * input.count > input.line.amountCents)
    return 'over_line';
  return null;
}

export type AppointmentAnswerProblem = 'not_yours' | 'already_answered' | 'cancelled' | 'expired';

/** Whether the person may answer the appointment today. */
export function appointmentAnswerProblem(
  appointment: {
    userId: string;
    status: AppointmentStatus;
    cancelled: boolean;
    respondBy: string;
  },
  userId: string,
  today: string,
): AppointmentAnswerProblem | null {
  if (appointment.userId !== userId) return 'not_yours';
  if (appointment.cancelled) return 'cancelled';
  if (appointment.status !== 'issued') return 'already_answered';
  if (today > appointment.respondBy) return 'expired';
  return null;
}

/** What an appointment holds of its line: promised while issued or accepted, committed once accepted. */
export function appointmentWeight(a: { status: AppointmentStatus; cancelled: boolean }): {
  promised: boolean;
  committed: boolean;
} {
  if (a.cancelled || a.status === 'declined') return { promised: false, committed: false };
  return { promised: true, committed: a.status === 'accepted' };
}
