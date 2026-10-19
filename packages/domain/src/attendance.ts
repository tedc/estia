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

export interface AttendanceOptions {
  /** Share of the limit at which the student is flagged, e.g. 0.8 = 80% of allowed absences. */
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
  const allowedAbsentMinutes = Math.floor(totals.annualMinutes * (1 - REQUIRED_ATTENDANCE_SHARE));
  const countedAbsentMinutes = Math.max(0, totals.absentMinutes - totals.derogatedMinutes);
  const remainingMinutes = Math.max(0, allowedAbsentMinutes - countedAbsentMinutes);

  let status: AttendanceStatus = 'ok';
  if (countedAbsentMinutes > allowedAbsentMinutes) status = 'over_limit';
  else if (countedAbsentMinutes >= allowedAbsentMinutes * options.warningShare) status = 'at_risk';

  return { status, allowedAbsentMinutes, countedAbsentMinutes, remainingMinutes };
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
