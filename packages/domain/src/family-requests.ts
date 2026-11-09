import { type ActChannel, type ActWhere, inRegister, onPaper } from './paper-or-register';

/**
 * Three acts of the family, each on paper or in the register as the school chooses (HYB-5, built
 * on the blocks of HYB-1): the pickup delegation, the request of a standing permission (a fixed
 * exit for the school bus) and the request of an early exit on a given day.
 */
export const FAMILY_ACTS = ['pickupDelegation', 'standingPermission', 'earlyExit'] as const;
export type FamilyAct = (typeof FAMILY_ACTS)[number];

/**
 * Who accepts or refuses the early exit asked by the family: the teachers of the class that day
 * and the presidenza (`class_teachers`), or the presidenza only. New values may be added.
 */
export const EARLY_EXIT_DECIDERS = ['class_teachers', 'presidenza'] as const;
export type EarlyExitDeciders = (typeof EARLY_EXIT_DECIDERS)[number];

/** The school's choice for the three acts of the family. */
export interface FamilyActPolicy {
  pickupDelegation: ActChannel;
  standingPermission: ActChannel;
  earlyExit: ActChannel;
  earlyExitDeciders: EarlyExitDeciders;
}

/** Until the school decides: every act in the register and on paper; the class may decide. */
export const DEFAULT_FAMILY_ACT_POLICY: FamilyActPolicy = {
  pickupDelegation: 'both',
  standingPermission: 'both',
  earlyExit: 'both',
  earlyExitDeciders: 'class_teachers',
};

/** A stored value the register no longer knows reads as the default, never narrower. */
export function earlyExitDecidersOf(stored: string): EarlyExitDeciders {
  return (EARLY_EXIT_DECIDERS as readonly string[]).includes(stored)
    ? (stored as EarlyExitDeciders)
    : DEFAULT_FAMILY_ACT_POLICY.earlyExitDeciders;
}

export type FamilyActRefusal = 'register_not_used' | 'paper_not_used';

/**
 * Whether an act of the family may be done there: in the register by the family itself, or on
 * paper recorded by the school. What was already done stays valid if the school changes its mind.
 */
export function checkFamilyActChannel(
  channel: ActChannel,
  where: ActWhere,
): { ok: true } | { ok: false; reason: FamilyActRefusal } {
  if (where === 'register' && !inRegister(channel))
    return { ok: false, reason: 'register_not_used' };
  if (where === 'paper' && !onPaper(channel)) return { ok: false, reason: 'paper_not_used' };
  return { ok: true };
}

/** How a request of the family was decided: added over time, never renamed. */
export const REQUEST_DECISIONS = ['granted', 'refused'] as const;
export type RequestDecision = (typeof REQUEST_DECISIONS)[number];

/** Where a request stands: waiting, granted, refused, or withdrawn (cancelled with a reason). */
export type RequestState = 'pending' | RequestDecision | 'withdrawn';

export function requestState(r: { cancelled: boolean; decision: string | null }): RequestState {
  if (r.cancelled) return 'withdrawn';
  if (r.decision === 'granted' || r.decision === 'refused') return r.decision;
  return 'pending';
}

export type RequestDecisionRefusal = 'request_withdrawn' | 'already_decided';

/** A request is decided once, while it is waiting; a withdrawn one is not decided any more. */
export function checkRequestDecision(r: {
  cancelled: boolean;
  decision: string | null;
}): { ok: true } | { ok: false; reason: RequestDecisionRefusal } {
  const state = requestState(r);
  if (state === 'withdrawn') return { ok: false, reason: 'request_withdrawn' };
  if (state !== 'pending') return { ok: false, reason: 'already_decided' };
  return { ok: true };
}

export type FamilyRequestRefusal = 'date_past' | 'signed_in_future' | 'signed_after_date';

/**
 * A request of the family: in the register it is for today or later; on paper the date written on
 * the sheet is not in the future, and an early exit asked on paper is signed before the day.
 */
export function checkFamilyRequest(input: {
  /** The day of the early exit, or the first day of the standing permission. */
  date: string;
  today: string;
  /** The date written on the paper sheet; null in the register. */
  signedOn: string | null;
}): { ok: true } | { ok: false; reason: FamilyRequestRefusal } {
  if (input.signedOn === null) {
    if (input.date < input.today) return { ok: false, reason: 'date_past' };
    return { ok: true };
  }
  if (input.signedOn > input.today) return { ok: false, reason: 'signed_in_future' };
  if (input.signedOn > input.date) return { ok: false, reason: 'signed_after_date' };
  return { ok: true };
}

/** Who may accept or refuse an early exit asked by the family, under the school's choice. */
export function mayDecideEarlyExit(
  deciders: EarlyExitDeciders,
  who: { presidenza: boolean; teachesClass: boolean },
): boolean {
  return who.presidenza || (deciders === 'class_teachers' && who.teachesClass);
}

export type EarlyExitUseRefusal = 'request_not_for_exit' | 'request_withdrawn' | 'request_refused';

/**
 * An early exit recorded under a request of the family cites it: the request must be of that
 * student and that day, not withdrawn nor refused. A request still waiting is accepted by who
 * records the exit, in the same act (`accept`).
 */
export function checkEarlyExitUse(
  request: { studentId: string; date: string; cancelled: boolean; decision: string | null },
  exit: { studentId: string; date: string; kind: string },
): { ok: true; accept: boolean } | { ok: false; reason: EarlyExitUseRefusal } {
  if (
    exit.kind !== 'early_exit' ||
    request.studentId !== exit.studentId ||
    request.date !== exit.date
  )
    return { ok: false, reason: 'request_not_for_exit' };
  const state = requestState(request);
  if (state === 'withdrawn') return { ok: false, reason: 'request_withdrawn' };
  if (state === 'refused') return { ok: false, reason: 'request_refused' };
  return { ok: true, accept: state === 'pending' };
}
