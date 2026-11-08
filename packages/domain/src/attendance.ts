/**
 * Validity of the school year (DPR 122/2009, art. 14, c. 7): a student must attend at least
 * three quarters of their personalised annual timetable. Absences covered by the deroghe
 * approved by the collegio docenti do not count. Everything is in minutes: the rule is on
 * hours of lesson, not on days.
 */
export interface AttendanceTotals {
  /** Personalised annual timetable (monte ore annuale personalizzato). */
  annualMinutes: number;
  /** All missed lesson time so far: absences, late entries, early exits, hourly absences. */
  absentMinutes: number;
  /** Part of `absentMinutes` covered by a derogation. */
  derogatedMinutes: number;
}

/**
 * Choices of the school (`schools.attendance_warning_share`), not of the law: the three quarters
 * of attendance are of the law and stay a constant below.
 */
export interface AttendanceOptions {
  /**
   * Share of the limit at which the student is flagged «at risk», e.g. 0.8 = 80% of the allowed
   * absences. Greater than 0, at most 1 (1: flagged only on reaching the limit).
   */
  warningShare: number;
}

export type AttendanceStatus = 'ok' | 'at_risk' | 'over_limit';

export interface AttendanceValidity {
  status: AttendanceStatus;
  /** Absence minutes allowed in the year (one quarter of the timetable). */
  allowedAbsentMinutes: number;
  /** Absence minutes that count towards the limit (derogations excluded). */
  countedAbsentMinutes: number;
  /** Minutes still allowed before the limit; 0 once over it. */
  remainingMinutes: number;
}

export const DEFAULT_ATTENDANCE_OPTIONS: AttendanceOptions = { warningShare: 0.8 };

const REQUIRED_ATTENDANCE_SHARE = 3 / 4;

export function attendanceValidity(
  totals: AttendanceTotals,
  options: AttendanceOptions = DEFAULT_ATTENDANCE_OPTIONS,
): AttendanceValidity {
  assertNonNegative(totals);
  assertWarningShare(options.warningShare);
  const allowedAbsentMinutes = Math.floor(totals.annualMinutes * (1 - REQUIRED_ATTENDANCE_SHARE));
  const countedAbsentMinutes = Math.max(0, totals.absentMinutes - totals.derogatedMinutes);
  const remainingMinutes = Math.max(0, allowedAbsentMinutes - countedAbsentMinutes);

  let status: AttendanceStatus = 'ok';
  if (countedAbsentMinutes > allowedAbsentMinutes) status = 'over_limit';
  else if (countedAbsentMinutes >= allowedAbsentMinutes * options.warningShare) status = 'at_risk';

  return { status, allowedAbsentMinutes, countedAbsentMinutes, remainingMinutes };
}

function assertWarningShare(share: number): void {
  if (!Number.isFinite(share) || share <= 0 || share > 1) {
    throw new RangeError(`warningShare must be greater than 0 and at most 1, got ${share}`);
  }
}

function assertNonNegative(totals: AttendanceTotals): void {
  for (const [name, value] of Object.entries(totals)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`${name} must be a non-negative number, got ${value}`);
    }
  }
  if (totals.derogatedMinutes > totals.absentMinutes) {
    throw new RangeError('derogatedMinutes cannot exceed absentMinutes');
  }
}

/**
 * Why a student has their own monte ore (TT-2): a reduced timetable (PEI, PDP, decided by the
 * class council), the hours of religion of a student who does not take it and leaves school, an
 * exemption that takes the student out of some lessons, another act. Which of these reduce the
 * monte ore by law is to be verified; the school chooses which it admits (`PersonalMinutesPolicy`).
 */
export const ANNUAL_MINUTES_REASONS = [
  'reduced_timetable',
  'religion_opt_out',
  'exemption',
  'other',
] as const;
export type AnnualMinutesReason = (typeof ANNUAL_MINUTES_REASONS)[number];

/** The school's choice (`schools.personal_minutes_*`), not the law's. */
export interface PersonalMinutesPolicy {
  /** The reasons the school admits for a personal monte ore. */
  reasons: readonly AnnualMinutesReason[];
  /** Whether the act that decided it (a deliberation, a PEI) must be named. */
  referenceRequired: boolean;
}

export const DEFAULT_PERSONAL_MINUTES_POLICY: PersonalMinutesPolicy = {
  reasons: ANNUAL_MINUTES_REASONS,
  referenceRequired: true,
};

export interface PersonalAnnualMinutes {
  annualMinutes: number;
  reason: string;
  reference?: string | null;
}

export type PersonalMinutesError =
  | 'not_positive'
  | 'above_class_minutes'
  | 'reason_not_allowed'
  | 'reference_required';

/**
 * Whether a personal monte ore may be recorded: whole minutes above zero, never above the class
 * one (when the class has one), for a reason the school admits, with the act when it asks for it.
 */
export function checkPersonalAnnualMinutes(
  input: PersonalAnnualMinutes,
  classMinutes: number | null,
  policy: PersonalMinutesPolicy = DEFAULT_PERSONAL_MINUTES_POLICY,
): { ok: true } | { ok: false; error: PersonalMinutesError } {
  if (!Number.isInteger(input.annualMinutes) || input.annualMinutes <= 0)
    return { ok: false, error: 'not_positive' };
  if (classMinutes !== null && input.annualMinutes > classMinutes)
    return { ok: false, error: 'above_class_minutes' };
  if (!(policy.reasons as readonly string[]).includes(input.reason))
    return { ok: false, error: 'reason_not_allowed' };
  if (policy.referenceRequired && !input.reference?.trim())
    return { ok: false, error: 'reference_required' };
  return { ok: true };
}

/**
 * The monte ore the absence limit is computed on: the student's own when there is one, never
 * above the class one (the class timetable may have shrunk after it was recorded).
 */
export function effectiveAnnualMinutes(
  classMinutes: number | null,
  personalMinutes: number | null,
): { minutes: number | null; source: 'class' | 'personal' } {
  if (personalMinutes === null) return { minutes: classMinutes, source: 'class' };
  if (classMinutes !== null && classMinutes < personalMinutes)
    return { minutes: classMinutes, source: 'class' };
  return { minutes: personalMinutes, source: 'personal' };
}
