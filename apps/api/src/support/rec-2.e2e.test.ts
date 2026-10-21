import { periods, scrutinies, scrutinyDebts } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK REC-2: togli lo skip e fallo passare.
// O.M. 92/2007, art. 7: the family of a student with a debt may declare, formally, that it will
// not use the recovery course the school organises (the student still sits the test). Proposed:
// `POST /scrutiny-debts/:id/opt-out` by a guardian who may act (or the student of age), once,
// with the date; the school sees it in the candidates of the course (`optedOut`) and in
// `GET /students/:id/debts`. It is an act: withdrawn by cancellation, never edited.
describe.skip('recovery: the family declines the course (REC-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    // A closed final scrutinio with a debt, written directly as in support.e2e.test.ts.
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
    ids.course = await created(
      s.secretary.post('/support-courses', {
        schoolYearId: s.yearId,
        kind: 'recovery_course',
        subjectId: s.subjectId,
        title: 'Recupero estivo di storia dell’arte',
        teacherId: s.teacher.userId,
        startsOn: '2027-06-20',
        endsOn: '2027-07-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is declared once by the family, not by a teacher or another parent', async () => {
    const stranger = await addMember(s, 'guardian', 'Genitore Estraneo');
    const optOut = { declaredOn: '2027-06-15' };
    expect(
      error(await s.teacher.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut)),
    ).toEqual([403, 'not_your_student']);
    expect(
      error(await stranger.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut)),
    ).toEqual([403, 'not_your_student']);
    await created(s.parent.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut));
    expect(
      error(await s.parent.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut)),
    ).toEqual([409, 'already_exists']);
  });

  it('is seen by the school among the candidates and in the debts', async () => {
    const candidates = (
      await s.teacher.client.get(`/support-courses/${ids.course}/candidates`)
    ).json();
    expect(candidates).toMatchObject([
      { debtId: ids.debt, optedOut: true, optedOutOn: '2027-06-15' },
    ]);
    const debts = (await s.parent.client.get(`/students/${s.studentId}/debts`)).json();
    expect(debts[0]).toMatchObject({ optedOut: true });
  });
});
