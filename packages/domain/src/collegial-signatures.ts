import {
  type ActChannel,
  type ActProgress,
  actChannelOf,
  actProgress,
  inRegister,
  onPaper,
} from './paper-or-register';

/**
 * Collegial bodies and scrutini between paper and register (HYB-7). Three steps, each with the
 * school's choice of `register`, `paper` or `both` (HYB-1):
 *
 * - the attendance of a meeting: every member marks «presente» in the register with a tap, or
 *   signs the printed attendance sheet that the secretary then records in the register;
 * - the minutes, of a meeting and of a scrutinio: signed by the chair and the secretary in the
 *   register, or «firmato su carta» recorded by the office with the date of the sheet;
 * - the tabellone of a scrutinio: signed by the chair, the secretary and (if the school asks) by
 *   every teacher of the council, in the register or on paper.
 *
 * Once signed in one way or the other the minutes are closed, as an approval closed them.
 */
export interface CollegialSignaturePolicy {
  attendance: ActChannel;
  minutes: ActChannel;
  board: ActChannel;
  /** The teachers of the council sign the tabellone too, not only the chair and the secretary. */
  boardTeachersSign: boolean;
}

export const DEFAULT_COLLEGIAL_SIGNATURE_POLICY: CollegialSignaturePolicy = {
  attendance: 'both',
  minutes: 'both',
  board: 'both',
  boardTeachersSign: true,
};

/** The school's choice as stored: a value the register no longer knows reads as both. */
export function collegialSignaturePolicyOf(stored: {
  attendance: string;
  minutes: string;
  board: string;
  boardTeachersSign: boolean;
}): CollegialSignaturePolicy {
  return {
    attendance: actChannelOf(stored.attendance),
    minutes: actChannelOf(stored.minutes),
    board: actChannelOf(stored.board),
    boardTeachersSign: stored.boardTeachersSign,
  };
}

/** Who signs a collegial act. Values may be added, never renamed. */
export const COLLEGIAL_SIGNER_ROLES = ['chair', 'secretary', 'teacher'] as const;
export type CollegialSignerRole = (typeof COLLEGIAL_SIGNER_ROLES)[number];

/**
 * How a member's attendance was taken: by the secretary in the register, by the member with a tap
 * (`self`), or by the secretary from the signed attendance sheet (`sheet`).
 */
export const ATTENDANCE_SOURCES = ['register', 'self', 'sheet'] as const;
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number];

/** A signature the act wants: a role (anyone who holds it) or, for a teacher, that person. */
export interface SignatureSlot {
  role: CollegialSignerRole;
  /** For a teacher: who; for the chair and the secretary: who is named, if the register knows. */
  userId: string | null;
  displayName: string | null;
}

/** A signature given in the register. */
export interface GivenSignature {
  userId: string;
  role: CollegialSignerRole;
  signedAt: string;
}

interface Person {
  userId: string | null;
  displayName: string;
}

const slotOf = (role: CollegialSignerRole, person?: Person | null): SignatureSlot => ({
  role,
  userId: person?.userId ?? null,
  displayName: person?.displayName ?? null,
});

/** The minutes, of a meeting or of a scrutinio: the chair and the secretary sign. */
export function minutesSlots(named: { chair?: Person | null; secretary?: Person | null } = {}) {
  return [slotOf('chair', named.chair), slotOf('secretary', named.secretary)];
}

/**
 * The tabellone: the chair and the secretary and, when the school asks, every teacher of the
 * council (a teacher who signed as chair or secretary has signed as a teacher too).
 */
export function boardSlots(
  teachers: readonly { userId: string; displayName: string }[],
  teachersSign: boolean,
  named: { chair?: Person | null; secretary?: Person | null } = {},
): SignatureSlot[] {
  return [
    ...minutesSlots(named),
    ...(teachersSign ? teachers.map((t) => slotOf('teacher', t)) : []),
  ];
}

/** The signature that fills a slot: the role's for chair and secretary, the person's for a teacher. */
export function slotSignature(
  slot: SignatureSlot,
  given: readonly GivenSignature[],
): GivenSignature | null {
  if (slot.role === 'teacher') return given.find((g) => g.userId === slot.userId) ?? null;
  return given.find((g) => g.role === slot.role) ?? null;
}

export interface SignaturesProgress extends ActProgress {
  /** Slots already filled in the register. */
  signed: number;
  /** Slots the act wants. */
  of: number;
}

/**
 * Where the signatures of a collegial act stand under the school's choice: done in the register
 * when every slot is filled (at the last signature), or on paper with a standing record.
 */
export function signaturesProgress(
  slots: readonly SignatureSlot[],
  given: readonly GivenSignature[],
  paperAt: string | null,
  channel: ActChannel = 'both',
): SignaturesProgress {
  const filled = slots.map((s) => slotSignature(s, given));
  const complete = slots.length > 0 && filled.every(Boolean);
  const registerAt = complete
    ? filled.reduce((last, g) => (g && g.signedAt > last ? g.signedAt : last), '')
    : null;
  return {
    ...actProgress({ registerAt, paperAt }, channel),
    signed: filled.filter(Boolean).length,
    of: slots.length,
  };
}

export type RegisterSignatureRefusal =
  | 'register_not_used'
  | 'teachers_do_not_sign'
  | 'already_signed'
  | 'role_taken';

export type RegisterSignatureCheck<R extends string = never> =
  | { ok: true }
  | { ok: false; reason: RegisterSignatureRefusal | R };

/**
 * Whether a person may sign a collegial act in the register in a role: the school must take the
 * register for the step, the act must be ready (the flow says why not, `refusal`), a person signs
 * once, and the chair and the secretary sign once each (a teacher signs for themselves, only where
 * the school has every teacher sign: `teachersSign`, true when not given).
 */
export function checkRegisterSignature<R extends string = never>(input: {
  channel: ActChannel;
  role: CollegialSignerRole;
  userId: string;
  given: readonly GivenSignature[];
  refusal?: R | null;
  teachersSign?: boolean;
}): RegisterSignatureCheck<R> {
  if (!inRegister(input.channel)) return { ok: false, reason: 'register_not_used' };
  if (input.role === 'teacher' && input.teachersSign === false)
    return { ok: false, reason: 'teachers_do_not_sign' };
  if (input.refusal) return { ok: false, reason: input.refusal };
  if (input.given.some((g) => g.userId === input.userId))
    return { ok: false, reason: 'already_signed' };
  if (input.role !== 'teacher' && input.given.some((g) => g.role === input.role))
    return { ok: false, reason: 'role_taken' };
  return { ok: true };
}

export type SelfAttendanceRefusal =
  | 'register_not_used'
  | 'meeting_cancelled'
  | 'minutes_approved'
  | 'not_meeting_day'
  | 'already_recorded';

/**
 * Whether a convened member may mark themselves present with a tap: the school takes the register
 * for the attendance, the meeting stands, its minutes are not closed, it is the day of the meeting
 * and their attendance is not recorded yet (a recorded one is corrected by the secretary).
 */
export function checkSelfAttendance(input: {
  channel: ActChannel;
  cancelled: boolean;
  minutesClosed: boolean;
  today: string;
  meetingDay: string;
  recorded: boolean;
}): { ok: true } | { ok: false; reason: SelfAttendanceRefusal } {
  if (!inRegister(input.channel)) return { ok: false, reason: 'register_not_used' };
  if (input.cancelled) return { ok: false, reason: 'meeting_cancelled' };
  if (input.minutesClosed) return { ok: false, reason: 'minutes_approved' };
  if (input.today !== input.meetingDay) return { ok: false, reason: 'not_meeting_day' };
  if (input.recorded) return { ok: false, reason: 'already_recorded' };
  return { ok: true };
}

/**
 * Whether the secretary may record the attendance this way: from the signed sheet only where the
 * school takes paper, directly in the register only where it takes the register.
 */
export function checkAttendanceRecording(
  channel: ActChannel,
  fromSheet: boolean,
):
  | { ok: true; source: AttendanceSource }
  | { ok: false; reason: 'paper_not_used' | 'register_not_used' } {
  if (fromSheet)
    return onPaper(channel)
      ? { ok: true, source: 'sheet' }
      : { ok: false, reason: 'paper_not_used' };
  return inRegister(channel)
    ? { ok: true, source: 'register' }
    : { ok: false, reason: 'register_not_used' };
}

/** A stored source the register no longer knows reads as `register`, never breaks. */
export function attendanceSourceOf(stored: string | null): AttendanceSource | null {
  if (stored === null) return null;
  return (ATTENDANCE_SOURCES as readonly string[]).includes(stored)
    ? (stored as AttendanceSource)
    : 'register';
}
