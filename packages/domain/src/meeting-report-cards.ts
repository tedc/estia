import {
  type ActChannel,
  type ActProgress,
  actChannelOf,
  actProgress,
  checkPaperRecord,
  inRegister,
  onPaper,
  type PaperRecordCheck,
} from './paper-or-register';

/**
 * Meetings and report cards between paper and register (HYB-10). The school decides, for each
 * step, which forms it uses (`ActChannel` of HYB-1):
 * - `meetingBooking`: the family books a meeting in the register (`register`), the request comes
 *   on the diary or by phone and the teacher or the office books it for the family (`paper`), or
 *   both;
 * - `reportCardReceipt`: the family confirms in the register that it has seen the pagella
 *   (`register`), the office records the pagella handed over and signed (`paper`), or both.
 * Both start with `both`, the widest choice.
 */
export interface MeetingReportCardPolicy {
  meetingBooking: ActChannel;
  reportCardReceipt: ActChannel;
}

export const DEFAULT_MEETING_REPORT_CARD_POLICY: Readonly<MeetingReportCardPolicy> = Object.freeze({
  meetingBooking: 'both',
  reportCardReceipt: 'both',
});

/** The stored choices of the school; a value the register no longer knows reads as both. */
export function meetingReportCardPolicyOf(stored: {
  meetingBooking: string;
  reportCardReceipt: string;
}): MeetingReportCardPolicy {
  return {
    meetingBooking: actChannelOf(stored.meetingBooking),
    reportCardReceipt: actChannelOf(stored.reportCardReceipt),
  };
}

/** Who books a meeting: the guardian with their account, or the staff for them. */
export type MeetingBooker = 'guardian' | 'on_behalf';

export type BookingChannelRefusal = 'register_booking_not_used' | 'on_behalf_booking_not_used';

/**
 * Whether a booking may be made this way under the school's choice: the guardian books in the
 * register only where the school takes the register; the teacher or the office book for a
 * guardian (a request on the diary, by phone) only where the school takes paper.
 */
export function checkBookingChannel(
  channel: ActChannel,
  booker: MeetingBooker,
): { ok: true } | { ok: false; reason: BookingChannelRefusal } {
  if (booker === 'guardian' && !inRegister(channel))
    return { ok: false, reason: 'register_booking_not_used' };
  if (booker === 'on_behalf' && !onPaper(channel))
    return { ok: false, reason: 'on_behalf_booking_not_used' };
  return { ok: true };
}

export type MeetingHeldRefusal = 'booking_cancelled' | 'already_held' | 'meeting_not_started';

/**
 * Whether the teacher may mark a meeting «colloquio avvenuto»: a standing booking of a standing
 * slot, not marked yet, whose time has come.
 */
export function checkMeetingHeld(state: {
  bookingCancelled: boolean;
  slotCancelled: boolean;
  heldAt: Date | null;
  startsAt: Date;
  now: Date;
}): { ok: true } | { ok: false; reason: MeetingHeldRefusal } {
  if (state.bookingCancelled || state.slotCancelled)
    return { ok: false, reason: 'booking_cancelled' };
  if (state.heldAt) return { ok: false, reason: 'already_held' };
  if (state.startsAt.getTime() > state.now.getTime())
    return { ok: false, reason: 'meeting_not_started' };
  return { ok: true };
}

/** What the register knows of the receipt of one pagella. */
export interface ReportCardReceiptTrace {
  /** The first confirmation of a guardian (or of the student of age) in the register. */
  acknowledgedAt: string | null;
  /** The standing record «consegnata e firmata» made by the office. */
  paperAt: string | null;
}

/** Where the receipt of a pagella stands under the school's choice (`actProgress` of HYB-1). */
export function reportCardReceiptProgress(
  trace: ReportCardReceiptTrace,
  channel: ActChannel,
): ActProgress {
  return actProgress({ registerAt: trace.acknowledgedAt, paperAt: trace.paperAt }, channel);
}

export type AcknowledgementRefusal =
  | 'register_receipt_not_used'
  | 'scrutiny_open'
  | 'already_acknowledged';

/**
 * Whether the family may confirm in the register that it has seen the pagella: the school takes
 * the register, the scrutinio is closed, and this person has not confirmed it already (each
 * guardian may confirm once; the first one counts).
 */
export function checkReportCardAcknowledgement(
  channel: ActChannel,
  state: { closed: boolean; acknowledgedByMe: boolean },
): { ok: true } | { ok: false; reason: AcknowledgementRefusal } {
  if (!inRegister(channel)) return { ok: false, reason: 'register_receipt_not_used' };
  if (!state.closed) return { ok: false, reason: 'scrutiny_open' };
  if (state.acknowledgedByMe) return { ok: false, reason: 'already_acknowledged' };
  return { ok: true };
}

export type PaperReceiptRefusal = 'scrutiny_open' | 'signed_on_in_future' | 'signed_on_too_early';

/**
 * Whether the office may record a pagella «consegnata e firmata»: the school takes paper, the
 * scrutinio is closed, the date written is not after today nor before the scrutinio closed, and
 * there is no standing record already (a wrong one is cancelled with a reason first).
 */
export function checkReportCardPaperReceipt(
  channel: ActChannel,
  state: { closedOn: string | null; signedOn: string; today: string; marked: boolean },
): PaperRecordCheck<PaperReceiptRefusal> {
  const refusal: PaperReceiptRefusal | null = !state.closedOn
    ? 'scrutiny_open'
    : state.signedOn > state.today
      ? 'signed_on_in_future'
      : state.signedOn < state.closedOn
        ? 'signed_on_too_early'
        : null;
  return checkPaperRecord(channel, { marked: state.marked, refusal });
}

export interface ReportCardReceiptSummary {
  total: number;
  inRegister: number;
  onPaper: number;
  missing: number;
}

/** The figures of a class: how many pagelle were seen in the register, handed on paper, missing. */
export function reportCardReceiptSummary(
  progress: readonly ActProgress[],
): ReportCardReceiptSummary {
  const where = (w: string | null) => progress.filter((p) => p.where === w).length;
  return {
    total: progress.length,
    inRegister: where('register'),
    onPaper: where('paper'),
    missing: where(null),
  };
}
