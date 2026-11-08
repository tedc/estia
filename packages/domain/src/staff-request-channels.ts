import { type ActChannel, type ActWhere, checkPaperRecord, inRegister } from './paper-or-register';

/**
 * The requests of the personnel between paper and register (HYB-9): ferie, permits, leaves, an
 * illness notice or a strike are submitted in the register by who asks, or on the paper form
 * handed in at the office, which records it for that person with the day it was handed in; the
 * decision is given in the register by who decides, or written on the form and recorded by the
 * office with who decided and when. Each school chooses which forms it takes for each step.
 */
export interface StaffRequestChannelPolicy {
  /** Where the requests are submitted. */
  submission: ActChannel;
  /** Where the decision is given. */
  decision: ActChannel;
}

/** Both, as the CCNL forms still circulate: either one counts. */
export const DEFAULT_STAFF_REQUEST_CHANNEL_POLICY: StaffRequestChannelPolicy = {
  submission: 'both',
  decision: 'both',
};

export type StaffRequestChannelRefusal =
  /** The school takes this step only on paper: the person hands in the form at the office. */
  | 'register_not_used'
  /** The school takes this step only in the register. */
  | 'paper_not_used'
  /** The day written on the paper is after today. */
  | 'date_in_future'
  /** The decision on paper is dated before the request was handed in. */
  | 'decided_before_submission';

export type StaffRequestChannelCheck =
  | { ok: true }
  | { ok: false; reason: StaffRequestChannelRefusal };

const refuse = (reason: StaffRequestChannelRefusal): StaffRequestChannelCheck => ({
  ok: false,
  reason,
});

/**
 * Whether a request may be submitted this way under the school's choice. On paper the day it was
 * handed in (`submittedOn`) cannot be after today: that day, not the day it is recorded, counts
 * for the notice the CCNL asks.
 */
export function checkStaffRequestSubmission(
  channel: ActChannel,
  where: ActWhere,
  today: string,
  submittedOn?: string | null,
): StaffRequestChannelCheck {
  if (where === 'register') return inRegister(channel) ? { ok: true } : refuse('register_not_used');
  return onPaperCheck(channel, submittedOn && submittedOn > today ? 'date_in_future' : null);
}

/**
 * Whether a decision may be given this way under the school's choice. On paper it carries the day
 * written on the form: not after today, not before the request was handed in.
 */
export function checkStaffRequestDecision(
  channel: ActChannel,
  where: ActWhere,
  today: string,
  paper?: { decidedOn: string; submittedOn: string } | null,
): StaffRequestChannelCheck {
  if (where === 'register') return inRegister(channel) ? { ok: true } : refuse('register_not_used');
  const refusal = !paper
    ? null
    : paper.decidedOn > today
      ? 'date_in_future'
      : paper.decidedOn < paper.submittedOn
        ? 'decided_before_submission'
        : null;
  return onPaperCheck(channel, refusal);
}

/** The paper way of a step (`checkPaperRecord` of HYB-1): a request is recorded once, so never marked. */
function onPaperCheck(
  channel: ActChannel,
  refusal: StaffRequestChannelRefusal | null,
): StaffRequestChannelCheck {
  const check = checkPaperRecord<StaffRequestChannelRefusal>(channel, { marked: false, refusal });
  if (check.ok) return check;
  return refuse(check.reason === 'already_marked' ? 'paper_not_used' : check.reason);
}

/**
 * The day a request counts as submitted, for the notice and the school year: the day the form was
 * handed in when on paper, the day of the register otherwise.
 */
export function staffRequestSubmittedOn(
  request: { channel: ActWhere; submittedOn: string | null },
  recordedOn: string,
): string {
  return request.channel === 'paper' && request.submittedOn ? request.submittedOn : recordedOn;
}
