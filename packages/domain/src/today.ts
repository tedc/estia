import type { AttendanceStatus } from './attendance';

/**
 * What a teacher has to do today, as pure rules: which hours are still unsigned and which
 * students need attention. The API gathers the data; these functions decide.
 */

/** An hour the teacher is expected to sign. `slot: null` = some lesson of that subject today. */
export interface ExpectedHour {
  classGroupId: string;
  subjectId: string;
  slot: number | null;
}

/** A lesson of today already signed by the teacher. */
export interface SignedHour {
  classGroupId: string;
  subjectId: string;
  slot: number;
}

/**
 * Expected hours with no matching signed lesson. With a timetable the match is exact (class,
 * subject, slot); without one (`slot: null`) any signed lesson of that class and subject counts.
 * Duplicates in `expected` (co-teaching entries of the same hour) are reported once.
 */
export function unsignedHours(
  expected: readonly ExpectedHour[],
  signed: readonly SignedHour[],
): ExpectedHour[] {
  const seen = new Set<string>();
  const result: ExpectedHour[] = [];
  for (const hour of expected) {
    const key = `${hour.classGroupId}|${hour.subjectId}|${hour.slot ?? '*'}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const done = signed.some(
      (s) =>
        s.classGroupId === hour.classGroupId &&
        s.subjectId === hour.subjectId &&
        (hour.slot === null || s.slot === hour.slot),
    );
    if (!done) result.push(hour);
  }
  return result.sort(
    (a, b) =>
      (a.slot ?? 0) - (b.slot ?? 0) ||
      a.classGroupId.localeCompare(b.classGroupId) ||
      a.subjectId.localeCompare(b.subjectId),
  );
}

export type RiskReason =
  | { kind: 'attendance'; status: Exclude<AttendanceStatus, 'ok'> }
  | { kind: 'low_average'; subjectId: string; average: number };

export interface StudentRiskInput {
  /** Year validity; `unknown` when the class has no annual timetable. */
  validity: AttendanceStatus | 'unknown';
  /** Averages in the subjects the teacher teaches; `null` = no grade yet. */
  averages: readonly { subjectId: string; average: number | null }[];
}

export interface RiskOptions {
  /** Below this the average is insufficient (sufficienza): 6 in Italian secondary schools. */
  passMark: number;
}

export const DEFAULT_RISK_OPTIONS: RiskOptions = { passMark: 6 };

/** Why a student needs attention; empty when nothing is wrong (or nothing is known yet). */
export function studentRiskReasons(
  input: StudentRiskInput,
  options: RiskOptions = DEFAULT_RISK_OPTIONS,
): RiskReason[] {
  const reasons: RiskReason[] = [];
  if (input.validity === 'at_risk' || input.validity === 'over_limit') {
    reasons.push({ kind: 'attendance', status: input.validity });
  }
  for (const { subjectId, average } of input.averages) {
    if (average !== null && average < options.passMark) {
      reasons.push({ kind: 'low_average', subjectId, average });
    }
  }
  return reasons;
}
