import { periods, schools, scrutinies, scrutinyDebts } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

// O.M. 92/2007, art. 7: the family of a student with a debt may declare, formally, that it will
// not use the recovery course the school organises (the student still sits the test).
// `POST /scrutiny-debts/:id/opt-out` by a guardian who may act (or the student of age, if the
// school allows it), or by the office for a declaration delivered on paper; once, with the date;
// the school sees it in the candidates of the course (`optedOut`) and in `GET /students/:id/debts`.
// It is an act: withdrawn by cancellation, never edited. The spec dated the declaration
// 2027-06-15 while the scrutinio closes today: a declaration cannot be dated in the future, so it
// is dated today (the default when `declaredOn` is left out).
describe.skipIf(!HAS_TEST_DATABASE)('recovery: the family declines the course (REC-2)', () => {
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
    const optOut = { declaredOn: todayInItaly() };
    expect(
      error(await s.teacher.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut)),
    ).toEqual([403, 'not_your_student']);
    expect(
      error(await stranger.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut)),
    ).toEqual([403, 'not_your_student']);
    expect(
      error(
        await s.parent.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, {
          declaredOn: '2099-01-01',
        }),
      ),
    ).toEqual([400, 'declared_in_future']);
    ids.optOut = await created(s.parent.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut));
    expect(
      error(await s.parent.client.post(`/scrutiny-debts/${ids.debt}/opt-out`, optOut)),
    ).toEqual([409, 'already_exists']);
  });

  it('is seen by the school among the candidates and in the debts', async () => {
    const candidates = (
      await s.teacher.client.get(`/support-courses/${ids.course}/candidates`)
    ).json();
    expect(candidates).toMatchObject([
      { debtId: ids.debt, optedOut: true, optedOutOn: todayInItaly(), optOutId: ids.optOut },
    ]);
    const debts = (await s.parent.client.get(`/students/${s.studentId}/debts`)).json();
    expect(debts[0]).toMatchObject({
      optedOut: true,
      optOut: { id: ids.optOut, declarer: 'guardian', declaredBy: s.parent.userId },
    });
  });

  it('keeps the student out of the course while the declaration stands', async () => {
    expect(
      error(
        await s.teacher.client.post(`/support-courses/${ids.course}/enrollments`, {
          studentId: s.studentId,
          debtId: ids.debt,
        }),
      ),
    ).toEqual([422, 'debt_opted_out']);
  });

  it('is withdrawn by who declared it or the office, then the office records one on paper', async () => {
    const reason = { reason: 'Ci abbiamo ripensato' };
    expect(
      error(await s.teacher.client.post(`/recovery-opt-outs/${ids.optOut}/cancel`, reason)),
    ).toEqual([403, 'not_your_declaration']);
    await created(s.parent.client.post(`/recovery-opt-outs/${ids.optOut}/cancel`, reason));
    expect(
      error(await s.parent.client.post(`/recovery-opt-outs/${ids.optOut}/cancel`, reason)),
    ).toEqual([422, 'opt_out_cancelled']);
    const debts = (await s.parent.client.get(`/students/${s.studentId}/debts`)).json();
    expect(debts[0]).toMatchObject({ optedOut: false, optOut: null });
    await created(s.secretary.post(`/scrutiny-debts/${ids.debt}/opt-out`, {}));
    const again = (await s.parent.client.get(`/students/${s.studentId}/debts`)).json();
    expect(again[0]).toMatchObject({ optedOut: true, optOut: { declarer: 'office' } });
  });

  it("never lets a family backdate a declaration past the school's deadline", async () => {
    // Another final scrutinio, closed 40 days ago, and a deadline of 15 days.
    const closedAt = new Date(Date.now() - 40 * 86_400_000);
    const closedOn = todayInItaly(closedAt);
    const periodId = newId('period');
    const scrutinyId = newId('scrutiny');
    const debtId = newId('scrutinyDebt');
    await h.owner.db.insert(periods).values({
      id: periodId,
      schoolId: s.schoolId,
      schoolYearId: s.yearId,
      kind: 'other',
      ordinal: 2,
      name: 'Anno precedente',
      startsOn: '2025-09-15',
      endsOn: '2026-06-10',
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
      id: debtId,
      schoolId: s.schoolId,
      scrutinyId,
      studentId: s.studentId,
      subjectId: s.subjectId,
      grade: 5,
      note: 'Il Barocco',
    });
    await h.owner.db
      .update(scrutinies)
      .set({ closedAt, closedBy: s.teacher.userId })
      .where(eq(scrutinies.id, scrutinyId));
    await h.owner.db
      .update(schools)
      .set({ recoveryOptOutDeadlineDays: 15 })
      .where(eq(schools.id, s.schoolId));
    try {
      expect(
        error(
          await s.parent.client.post(`/scrutiny-debts/${debtId}/opt-out`, { declaredOn: closedOn }),
        ),
      ).toEqual([400, 'declared_on_not_allowed']);
      expect(error(await s.parent.client.post(`/scrutiny-debts/${debtId}/opt-out`, {}))).toEqual([
        422,
        'opt_out_deadline_passed',
      ]);
      // The office records a declaration delivered on paper within the deadline, with its date.
      await created(
        s.secretary.post(`/scrutiny-debts/${debtId}/opt-out`, { declaredOn: closedOn }),
      );
    } finally {
      await h.owner.db
        .update(schools)
        .set({ recoveryOptOutDeadlineDays: null })
        .where(eq(schools.id, s.schoolId));
    }
  });
});
