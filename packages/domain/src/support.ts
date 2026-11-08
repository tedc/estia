import { addDays } from './calendar';
import type { RecoveryOptOutDeclarer, SupportCourseKind } from './vocabulary';

/**
 * Recovery and enrichment (recupero e potenziamento): courses and help desks beyond the lessons,
 * with their students, sessions and attendance. A recovery course is about one subject and can
 * take the students with a debt (carenza) in it.
 */

export interface CourseDraft {
  kind: SupportCourseKind;
  subjectId: string | null;
  startsOn: string;
  endsOn: string;
  capacity: number | null;
}

export type CourseCheck =
  | { ok: true }
  | { ok: false; reason: 'subject_required' | 'dates_out_of_order' | 'outside_school_year' };

/** Recovery courses and help desks are about a subject; dates in order, inside the year. */
export function checkSupportCourse(
  draft: CourseDraft,
  year: { startsOn: string; endsOn: string },
): CourseCheck {
  if (draft.kind !== 'enrichment' && draft.subjectId === null)
    return { ok: false, reason: 'subject_required' };
  if (draft.endsOn < draft.startsOn) return { ok: false, reason: 'dates_out_of_order' };
  if (draft.startsOn < year.startsOn || draft.endsOn > year.endsOn)
    return { ok: false, reason: 'outside_school_year' };
  return { ok: true };
}

export interface EnrollmentDraft {
  course: { subjectId: string | null; capacity: number | null; cancelled: boolean };
  /** Students already enrolled (not withdrawn). */
  enrolled: number;
  alreadyEnrolled: boolean;
  /** The debt the enrollment is for, if any, and whether the family declined its course. */
  debt: { subjectId: string; optedOut?: boolean } | null;
}

export type EnrollmentCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'course_cancelled'
        | 'course_full'
        | 'already_enrolled'
        | 'debt_of_other_subject'
        | 'debt_opted_out';
    };

export function checkSupportEnrollment(draft: EnrollmentDraft): EnrollmentCheck {
  if (draft.course.cancelled) return { ok: false, reason: 'course_cancelled' };
  if (draft.alreadyEnrolled) return { ok: false, reason: 'already_enrolled' };
  if (draft.course.capacity !== null && draft.enrolled >= draft.course.capacity)
    return { ok: false, reason: 'course_full' };
  if (draft.debt && draft.debt.subjectId !== draft.course.subjectId)
    return { ok: false, reason: 'debt_of_other_subject' };
  if (draft.debt?.optedOut) return { ok: false, reason: 'debt_opted_out' };
  return { ok: true };
}

export interface AttendanceSummary {
  sessions: number;
  attended: number;
  minutes: number;
  attendedMinutes: number;
  /** Share of minutes attended, 0–1; `null` with no session yet. */
  rate: number | null;
}

/** Attendance of one student over the sessions of a course (a missing mark = absent). */
export function supportAttendance(
  sessions: readonly { id: string; durationMinutes: number }[],
  present: ReadonlySet<string>,
): AttendanceSummary {
  const minutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const attendedSessions = sessions.filter((s) => present.has(s.id));
  const attendedMinutes = attendedSessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  return {
    sessions: sessions.length,
    attended: attendedSessions.length,
    minutes,
    attendedMinutes,
    rate: minutes === 0 ? null : attendedMinutes / minutes,
  };
}

/**
 * The school's rules for the declaration that a student will not use the recovery course of a
 * debt (O.M. 92/2007, art. 7; REC-2): whether a student of age declares on their own, and in how
 * many days after the final scrutinio closed (`null`: no deadline).
 */
export interface RecoveryOptOutPolicy {
  adultStudentDeclares: boolean;
  deadlineDays: number | null;
}

/** Until the school chooses: the student of age declares too, with no deadline. */
export const DEFAULT_RECOVERY_OPT_OUT_POLICY: RecoveryOptOutPolicy = {
  adultStudentDeclares: true,
  deadlineDays: null,
};
/** The longest deadline a school may set: the recovery courses run in the summer. */
export const MAX_RECOVERY_OPT_OUT_DEADLINE_DAYS = 120;

export interface RecoveryOptOutDraft {
  declarer: RecoveryOptOutDeclarer;
  /** Whether the student is of age on the day of the declaration. */
  studentIsAdult: boolean;
  declaredOn: string;
  today: string;
  /** The day (in Italy) the final scrutinio closed; `null` while it is open. */
  scrutinyClosedOn: string | null;
  /** A declaration for the debt already stands. */
  alreadyDeclared: boolean;
}

export type RecoveryOptOutCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'scrutiny_open'
        | 'guardian_required'
        | 'already_declared'
        | 'declared_in_future'
        | 'declared_before_scrutiny'
        | 'declared_on_not_allowed'
        | 'opt_out_deadline_passed';
    };

/**
 * A declaration of not using the recovery course: once per debt, after the final scrutinio, not
 * dated in the future, within the school's deadline. A student declares only when of age and the
 * school lets them; guardians and the office always may (who is a guardian is the API's concern).
 * Only the office, recording a declaration delivered on paper, dates it in the past: a guardian or
 * a student declares today, and the deadline is counted on the day they declare.
 */
export function checkRecoveryOptOut(
  draft: RecoveryOptOutDraft,
  policy: RecoveryOptOutPolicy = DEFAULT_RECOVERY_OPT_OUT_POLICY,
): RecoveryOptOutCheck {
  if (draft.scrutinyClosedOn === null) return { ok: false, reason: 'scrutiny_open' };
  if (draft.declarer === 'student' && !(draft.studentIsAdult && policy.adultStudentDeclares))
    return { ok: false, reason: 'guardian_required' };
  if (draft.alreadyDeclared) return { ok: false, reason: 'already_declared' };
  if (draft.declaredOn > draft.today) return { ok: false, reason: 'declared_in_future' };
  if (draft.declaredOn < draft.scrutinyClosedOn)
    return { ok: false, reason: 'declared_before_scrutiny' };
  if (draft.declarer !== 'office' && draft.declaredOn !== draft.today)
    return { ok: false, reason: 'declared_on_not_allowed' };
  const counted = draft.declarer === 'office' ? draft.declaredOn : draft.today;
  if (
    policy.deadlineDays !== null &&
    counted > addDays(draft.scrutinyClosedOn, policy.deadlineDays)
  )
    return { ok: false, reason: 'opt_out_deadline_passed' };
  return { ok: true };
}
