import { periods, scrutinies, scrutinyDebts } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** Recovery courses with their students, sessions, attendance and outcome, tied to the debts. */
describe.skipIf(!HAS_TEST_DATABASE)('recovery and enrichment, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const course = (extra: Record<string, unknown> = {}) => ({
    schoolYearId: s.yearId,
    kind: 'recovery_course',
    subjectId: s.subjectId,
    title: 'Recupero estivo di storia dell’arte',
    teacherId: s.teacher.userId,
    startsOn: '2027-06-20',
    endsOn: '2027-07-15',
    capacity: 2,
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    // A closed final scrutinio with a debt in the subject, written directly: its own test is
    // in apps/api/src/scrutiny/outcomes.e2e.test.ts.
    const periodId = newId('period');
    const scrutinyId = newId('scrutiny');
    ids.debt = newId('scrutinyDebt');
    await h.owner.db.insert(periods).values({
      id: periodId,
      schoolId: s.schoolId,
      schoolYearId: s.yearId,
      kind: 'other',
      ordinal: 1,
      name: 'Anno',
      startsOn: '2026-09-14',
      endsOn: '2027-06-10',
    });
    await h.owner.db.insert(scrutinies).values({
      id: scrutinyId,
      schoolId: s.schoolId,
      periodId,
      classGroupId: s.classId,
      isFinal: true,
      openedBy: s.teacher.userId,
    });
    await h.owner.db.insert(scrutinyDebts).values({
      id: ids.debt,
      schoolId: s.schoolId,
      scrutinyId,
      studentId: s.studentId,
      subjectId: s.subjectId,
      grade: 5,
      note: 'Il Gotico',
    });
    await h.owner.db
      .update(scrutinies)
      .set({ closedAt: new Date(), closedBy: s.teacher.userId })
      .where(eq(scrutinies.id, scrutinyId));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is organised by the administration, with a subject for recovery', async () => {
    expect(error(await s.teacher.client.post('/support-courses', course()))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(await s.secretary.post('/support-courses', course({ subjectId: undefined }))),
    ).toEqual([400, 'subject_required']);
    ids.course = await created(s.secretary.post('/support-courses', course()));
    ids.enrichment = await created(
      s.secretary.post(
        '/support-courses',
        course({ kind: 'enrichment', subjectId: undefined, title: 'Laboratorio di fotografia' }),
      ),
    );
  });

  it('proposes the students with a debt and enrolls them', async () => {
    const candidates = (
      await s.teacher.client.get(`/support-courses/${ids.course}/candidates`)
    ).json();
    expect(candidates).toMatchObject([{ debtId: ids.debt, studentId: s.studentId, grade: 5 }]);
    expect(
      error(
        await s.otherTeacher.client.post(`/support-courses/${ids.course}/enrollments`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([403, 'not_your_course']);
    expect(
      error(
        await s.secretary.post(`/support-courses/${ids.enrichment}/enrollments`, {
          studentId: s.studentId,
          debtId: ids.debt,
        }),
      ),
    ).toEqual([422, 'debt_of_other_subject']);
    ids.enrollment = await created(
      s.teacher.client.post(`/support-courses/${ids.course}/enrollments`, {
        studentId: s.studentId,
        debtId: ids.debt,
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/support-courses/${ids.course}/enrollments`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'already_enrolled']);
    expect(
      (await s.teacher.client.get(`/support-courses/${ids.course}/candidates`)).json(),
    ).toEqual([]);
  });

  it('keeps the sessions with attendance, and the outcome once', async () => {
    const session = (date: string, present: string[]) =>
      s.teacher.client.post(`/support-courses/${ids.course}/sessions`, {
        date,
        durationMinutes: 90,
        topic: 'Le cattedrali gotiche',
        presentEnrollmentIds: present,
      });
    await created(session('2027-06-21', [ids.enrollment as string]));
    await created(session('2027-06-23', []));
    expect(error(await session('2027-08-01', []))).toEqual([400, 'outside_course']);
    expect(
      error(
        await s.secretary.post(`/support-courses/${ids.course}/sessions`, {
          date: '2027-06-24',
          durationMinutes: 60,
          topic: 'Ripasso',
        }),
      ),
    ).toEqual([403, 'not_your_course']);
    const outcome = () =>
      s.teacher.client.post(`/support-enrollments/${ids.enrollment}/outcome`, {
        outcome: 'recovered',
        note: 'Lacune colmate',
      });
    await created(outcome());
    expect(error(await outcome())).toEqual([422, 'outcome_recorded']);
    const detail = (await s.secretary.get(`/support-courses/${ids.course}`)).json();
    expect(detail.enrollments[0]).toMatchObject({
      outcome: 'recovered',
      attendance: { sessions: 2, attended: 1, minutes: 180, attendedMinutes: 90, rate: 0.5 },
    });
  });

  it('shows the family its child’s courses only', async () => {
    const mine = (await s.parent.client.get(`/students/${s.studentId}/support-courses`)).json();
    expect(mine).toMatchObject([{ courseId: ids.course, outcome: 'recovered', debtId: ids.debt }]);
    const stranger = await addMember(s, 'guardian', 'Altro genitore');
    expect(error(await stranger.client.get(`/students/${s.studentId}/support-courses`))).toEqual([
      403,
      'not_your_student',
    ]);
    expect(error(await s.parent.client.get(`/support-courses/${ids.course}`))).toEqual([
      403,
      'not_your_course',
    ]);
  });

  // TEST-1: who must be refused.
  it('refuses the candidates to families and students, the outcome to other teachers', async () => {
    const student = await addMember(s, 'student', 'Studente Prova');
    const candidates = `/support-courses/${ids.course}/candidates`;
    expect(error(await s.parent.client.get(candidates))).toEqual([403, 'not_your_course']);
    expect(error(await student.client.get(candidates))).toEqual([403, 'not_your_course']);
    expect(
      error(
        await s.otherTeacher.client.post(`/support-enrollments/${ids.enrollment}/outcome`, {
          outcome: 'not_recovered',
        }),
      ),
    ).toEqual([403, 'not_your_course']);
  });
});
