import { describe, expect, it } from 'vitest';
import {
  checkRecoveryOptOut,
  checkSupportCourse,
  checkSupportEnrollment,
  DEFAULT_RECOVERY_OPT_OUT_POLICY,
  supportAttendance,
} from './support';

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
    expect(
      checkSupportEnrollment({ ...draft, debt: { subjectId: 'sbj_mat', optedOut: true } }),
    ).toMatchObject({ reason: 'debt_opted_out' });
  });
});

describe('checkRecoveryOptOut', () => {
  const draft = {
    declarer: 'guardian' as const,
    studentIsAdult: false,
    declaredOn: '2027-06-15',
    today: '2027-06-15',
    scrutinyClosedOn: '2027-06-12',
    alreadyDeclared: false,
  };
  it('is declared once, after the final scrutinio, not in the future', () => {
    expect(checkRecoveryOptOut(draft)).toEqual({ ok: true });
    expect(checkRecoveryOptOut({ ...draft, scrutinyClosedOn: null })).toMatchObject({
      reason: 'scrutiny_open',
    });
    expect(checkRecoveryOptOut({ ...draft, alreadyDeclared: true })).toMatchObject({
      reason: 'already_declared',
    });
    expect(checkRecoveryOptOut({ ...draft, declaredOn: '2027-06-16' })).toMatchObject({
      reason: 'declared_in_future',
    });
    expect(checkRecoveryOptOut({ ...draft, declaredOn: '2027-06-11' })).toMatchObject({
      reason: 'declared_before_scrutiny',
    });
    expect(checkRecoveryOptOut({ ...draft, declarer: 'office' })).toEqual({ ok: true });
  });

  it('lets only the office date a declaration in the past', () => {
    const past = { ...draft, declaredOn: '2027-06-13' };
    expect(checkRecoveryOptOut(past)).toMatchObject({ reason: 'declared_on_not_allowed' });
    expect(
      checkRecoveryOptOut({ ...past, declarer: 'student', studentIsAdult: true }),
    ).toMatchObject({ reason: 'declared_on_not_allowed' });
    expect(checkRecoveryOptOut({ ...past, declarer: 'office' })).toEqual({ ok: true });
  });

  it('lets a student declare only when of age and the school allows it', () => {
    expect(checkRecoveryOptOut({ ...draft, declarer: 'student' })).toMatchObject({
      reason: 'guardian_required',
    });
    expect(checkRecoveryOptOut({ ...draft, declarer: 'student', studentIsAdult: true })).toEqual({
      ok: true,
    });
    expect(
      checkRecoveryOptOut(
        { ...draft, declarer: 'student', studentIsAdult: true },
        { ...DEFAULT_RECOVERY_OPT_OUT_POLICY, adultStudentDeclares: false },
      ),
    ).toMatchObject({ reason: 'guardian_required' });
  });

  it("keeps the school's deadline, counted from the day the scrutinio closed", () => {
    const policy = { adultStudentDeclares: true, deadlineDays: 3 };
    expect(checkRecoveryOptOut(draft, policy)).toEqual({ ok: true });
    const office = { ...draft, declarer: 'office' as const };
    expect(
      checkRecoveryOptOut({ ...office, declaredOn: '2027-06-16', today: '2027-06-20' }, policy),
    ).toMatchObject({ reason: 'opt_out_deadline_passed' });
    expect(
      checkRecoveryOptOut({ ...office, declaredOn: '2027-06-15', today: '2027-06-20' }, policy),
    ).toEqual({ ok: true });
    expect(
      checkRecoveryOptOut({ ...office, declaredOn: '2027-06-16', today: '2027-06-20' }),
    ).toEqual({ ok: true });
  });

  it("counts a family's deadline on the day they declare, never on a date they give", () => {
    const policy = { adultStudentDeclares: true, deadlineDays: 3 };
    expect(
      checkRecoveryOptOut({ ...draft, declaredOn: '2027-06-20', today: '2027-06-20' }, policy),
    ).toMatchObject({ reason: 'opt_out_deadline_passed' });
    expect(
      checkRecoveryOptOut({ ...draft, declaredOn: '2027-06-12', today: '2027-06-20' }, policy),
    ).toMatchObject({ reason: 'declared_on_not_allowed' });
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
