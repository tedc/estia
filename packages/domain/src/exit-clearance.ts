import { isAdult } from './guardianship';
import { type ActChannel, onPaper } from './paper-or-register';

/**
 * Who may leave with the class when it leaves early (SUB-10, the rule of 24/11). A teacher is
 * absent and, instead of a substitute, the presidenza lets the class leave early; the families
 * get the notice with read receipts (SUB-6). A minor leaves only if a guardian took the «visto»
 * of that notice, in the register or on paper (the diary, the booklet); without it the minor
 * stays at school, supervised. A student of age leaves. A late entry changes nothing: nobody is
 * sent out of school.
 */

/**
 * The school's choice (a parameter, never fixed): whether minors need the visto for an early
 * exit of the class, where the visto may be taken (register, paper or both), and what the
 * register does when the exit of a minor without it is recorded (refuse, or warn and record).
 */
export interface ExitClearancePolicy {
  requireVisto: boolean;
  vistoChannel: ActChannel;
  withoutVisto: ExitWithoutVisto;
}

export const EXIT_WITHOUT_VISTO = ['refuse', 'warn'] as const;
export type ExitWithoutVisto = (typeof EXIT_WITHOUT_VISTO)[number];

export const DEFAULT_EXIT_CLEARANCE_POLICY: Readonly<ExitClearancePolicy> = {
  requireVisto: true,
  vistoChannel: 'both',
  withoutVisto: 'refuse',
};

/** A value the register no longer knows reads as refuse, the safer one: values are only added. */
export function exitWithoutVistoOf(stored: string): ExitWithoutVisto {
  return (EXIT_WITHOUT_VISTO as readonly string[]).includes(stored)
    ? (stored as ExitWithoutVisto)
    : 'refuse';
}

/**
 * Why a student may leave: of age; a guardian took the visto in the register, or on paper (the
 * teacher recorded the diary); the family already asked the exit that day (a request or a
 * standing permission at that time or earlier); or the school does not ask the visto.
 * New reasons may be added, never renamed.
 */
export const EXIT_CLEARANCE_REASONS = [
  'adult',
  'family_visto',
  'family_visto_on_paper',
  'family_request',
  'not_required',
  'no_visto',
] as const;
export type ExitClearanceReason = (typeof EXIT_CLEARANCE_REASONS)[number];

/** A guardian's read receipt of the notice: `mayAct` false for one excluded by a court. */
export interface GuardianReceipt {
  guardianId: string;
  mayAct: boolean;
  /** When they took the visto in the register; null = not yet. */
  readAt: string | null;
}

export interface ExitClearanceInput {
  birthDate: string;
  day: string;
  /** The receipts of the notice by the student's guardians (the student's own does not count). */
  receipts: readonly GuardianReceipt[];
  /** The standing «visto sul diario» the teacher recorded; null = none. */
  paperVisto: { recordedAt: string } | null;
  /** The family asked that the student leave that day by the class's exit time. */
  familyRequest: boolean;
}

export type ExitClearance =
  | {
      status: 'may_leave';
      reason: Exclude<ExitClearanceReason, 'no_visto'>;
      /** For a visto in the register: who took it and when (the earliest one). */
      guardianId?: string;
      at?: string;
    }
  | { status: 'must_stay'; reason: 'no_visto' };

/**
 * Whether the student may leave with the class. What was done is never hidden: a visto in the
 * register counts whatever the school chose later, and it wins over paper; a visto on paper counts
 * only where the school takes paper (`actProgress` of HYB-1). A guardian whose acts are excluded
 * never counts.
 */
export function exitClearance(
  input: ExitClearanceInput,
  policy: Pick<
    ExitClearancePolicy,
    'requireVisto' | 'vistoChannel'
  > = DEFAULT_EXIT_CLEARANCE_POLICY,
): ExitClearance {
  if (isAdult(input.birthDate, input.day)) return { status: 'may_leave', reason: 'adult' };
  if (!policy.requireVisto) return { status: 'may_leave', reason: 'not_required' };
  const read = input.receipts
    .filter((r) => r.mayAct && r.readAt !== null)
    .sort((a, b) => (a.readAt as string).localeCompare(b.readAt as string))[0];
  if (read)
    return {
      status: 'may_leave',
      reason: 'family_visto',
      guardianId: read.guardianId,
      at: read.readAt as string,
    };
  if (input.paperVisto && onPaper(policy.vistoChannel))
    return {
      status: 'may_leave',
      reason: 'family_visto_on_paper',
      at: input.paperVisto.recordedAt,
    };
  if (input.familyRequest) return { status: 'may_leave', reason: 'family_request' };
  return { status: 'must_stay', reason: 'no_visto' };
}

/**
 * Whether a family's own exit (a request of that day, a standing permission) covers the exit of
 * the class: its time is at or before the class leaves. A later time is not the family saying the
 * child may leave earlier.
 */
export function familyExitCovers(familyClock: string, classExitClock: string): boolean {
  return familyClock.slice(0, 5) <= classExitClock.slice(0, 5);
}

export type IndividualExitCheck =
  | { ok: true; warning?: 'exit_clearance_missing' }
  | { ok: false; reason: 'exit_clearance_missing' };

/**
 * The early exit of one student recorded on a day the class leaves early (SUB-10): at or after
 * the class's exit time, a minor without clearance does not leave, unless the exit itself is the
 * family's (a guardian came, a delegate, a request, a standing permission). Before the class's
 * exit it is an ordinary exit. The school chooses to refuse or to warn.
 */
export function checkIndividualExit(input: {
  clearance: ExitClearance;
  /** The exit's own authorisation is the family's. */
  byFamily: boolean;
  /** The student's exit time, and the class's; null = not known (counts as with the class). */
  exitClock: string | null;
  classExitClock: string | null;
  withoutVisto: ExitWithoutVisto;
}): IndividualExitCheck {
  if (input.clearance.status === 'may_leave' || input.byFamily) return { ok: true };
  if (
    input.exitClock !== null &&
    input.classExitClock !== null &&
    input.exitClock.slice(0, 5) < input.classExitClock.slice(0, 5)
  )
    return { ok: true };
  return input.withoutVisto === 'warn'
    ? { ok: true, warning: 'exit_clearance_missing' }
    : { ok: false, reason: 'exit_clearance_missing' };
}

/**
 * Where a student already is when the class leaves early (SUB-10): absent that day, or already
 * gone with an early exit of their own. Neither stays at school to be supervised, so the list of
 * who stays never counts them. New values may be added, never renamed.
 */
export const EXIT_AWAY = ['absent', 'left'] as const;
export type ExitAway = (typeof EXIT_AWAY)[number];

/** From the student's standing attendance of that day: a daily absence, or an early exit. */
export function awayAtClassExit(events: readonly { kind: string }[]): ExitAway | null {
  if (events.some((e) => e.kind === 'absence')) return 'absent';
  if (events.some((e) => e.kind === 'early_exit')) return 'left';
  return null;
}
