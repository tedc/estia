import type { SupportCourseKind } from './vocabulary';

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
  /** The debt the enrollment is for, if any. */
  debt: { subjectId: string } | null;
}

export type EnrollmentCheck =
  | { ok: true }
  | {
      ok: false;
      reason: 'course_cancelled' | 'course_full' | 'already_enrolled' | 'debt_of_other_subject';
    };

export function checkSupportEnrollment(draft: EnrollmentDraft): EnrollmentCheck {
  if (draft.course.cancelled) return { ok: false, reason: 'course_cancelled' };
  if (draft.alreadyEnrolled) return { ok: false, reason: 'already_enrolled' };
  if (draft.course.capacity !== null && draft.enrolled >= draft.course.capacity)
    return { ok: false, reason: 'course_full' };
  if (draft.debt && draft.debt.subjectId !== draft.course.subjectId)
    return { ok: false, reason: 'debt_of_other_subject' };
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
