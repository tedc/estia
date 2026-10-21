import { describe, expect, it } from 'vitest';
import { checkSupportCourse, checkSupportEnrollment, supportAttendance } from './support';

const year = { startsOn: '2026-09-01', endsOn: '2027-08-31' };

describe('checkSupportCourse', () => {
  const course = {
    kind: 'recovery_course' as const,
    subjectId: 'sbj_mat',
    startsOn: '2027-06-20',
    endsOn: '2027-07-15',
    capacity: 15,
  };
  it('wants a subject for recovery and help desks, dates in order inside the year', () => {
    expect(checkSupportCourse(course, year)).toEqual({ ok: true });
    expect(checkSupportCourse({ ...course, kind: 'enrichment', subjectId: null }, year)).toEqual({
      ok: true,
    });
    expect(checkSupportCourse({ ...course, kind: 'help_desk', subjectId: null }, year)).toEqual({
      ok: false,
      reason: 'subject_required',
    });
    expect(checkSupportCourse({ ...course, endsOn: '2027-06-01' }, year)).toEqual({
      ok: false,
      reason: 'dates_out_of_order',
    });
    expect(checkSupportCourse({ ...course, endsOn: '2027-09-15' }, year)).toEqual({
      ok: false,
      reason: 'outside_school_year',
    });
  });
});

describe('checkSupportEnrollment', () => {
  const draft = {
    course: { subjectId: 'sbj_mat', capacity: 2, cancelled: false },
    enrolled: 1,
    alreadyEnrolled: false,
    debt: { subjectId: 'sbj_mat' },
  };
  it('respects capacity, one enrollment, the subject of the debt', () => {
    expect(checkSupportEnrollment(draft)).toEqual({ ok: true });
    expect(checkSupportEnrollment({ ...draft, enrolled: 2 })).toEqual({
      ok: false,
      reason: 'course_full',
    });
    expect(checkSupportEnrollment({ ...draft, alreadyEnrolled: true })).toMatchObject({
      reason: 'already_enrolled',
    });
    expect(checkSupportEnrollment({ ...draft, debt: { subjectId: 'sbj_ita' } })).toMatchObject({
      reason: 'debt_of_other_subject',
    });
    expect(
      checkSupportEnrollment({ ...draft, course: { ...draft.course, cancelled: true } }),
    ).toMatchObject({ reason: 'course_cancelled' });
    expect(
      checkSupportEnrollment({
        ...draft,
        enrolled: 50,
        course: { ...draft.course, capacity: null },
      }),
    ).toEqual({ ok: true });
  });
});

describe('supportAttendance', () => {
  it('sums the minutes attended, null rate without sessions', () => {
    const sessions = [
      { id: 'a', durationMinutes: 60 },
      { id: 'b', durationMinutes: 90 },
    ];
    expect(supportAttendance(sessions, new Set(['b']))).toEqual({
      sessions: 2,
      attended: 1,
      minutes: 150,
      attendedMinutes: 90,
      rate: 0.6,
    });
    expect(supportAttendance([], new Set()).rate).toBeNull();
  });
});
