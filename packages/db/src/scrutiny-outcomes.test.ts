import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import {
  deferredOutcomes,
  periods,
  recoveryResults,
  scrutinies,
  scrutinyDebts,
  scrutinyMinutes,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('scrutiny outcomes', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const scrutinyId = newId('scrutiny');
  const run = (work: Parameters<typeof withTenant>[2], school: SeededSchool = a) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const debt = () => ({
    id: newId('scrutinyDebt'),
    schoolId: a.school.id,
    scrutinyId,
    studentId: a.student.id,
    subjectId: a.subject.id,
    grade: 5,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    const periodId = newId('period');
    await dbs.owner.insert(periods).values({
      id: periodId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'semester',
      ordinal: 2,
      name: 'Secondo quadrimestre',
      startsOn: '2027-02-01',
      endsOn: '2027-06-10',
    });
    await dbs.owner.insert(scrutinies).values({
      id: scrutinyId,
      schoolId: a.school.id,
      periodId,
      classGroupId: a.classGroup.id,
      isFinal: true,
      openedBy: a.teacher.id,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('changes debts while open, freezes them when the scrutinio closes', async () => {
    const first = debt();
    expect(await run((tx) => tx.insert(scrutinyDebts).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(scrutinyDebts).values({ ...debt(), grade: 6 }))).toMatch(
      /scrutiny_debts_grade_check/,
    );
    expect(await run((tx) => tx.delete(scrutinyDebts).where(eq(scrutinyDebts.id, first.id)))).toBe(
      'no error',
    );
    const kept = debt();
    await run((tx) => tx.insert(scrutinyDebts).values(kept));
    await dbs.owner
      .update(scrutinies)
      .set({ closedAt: new Date(), closedBy: a.teacher.id })
      .where(eq(scrutinies.id, scrutinyId));
    expect(
      await run((tx) => tx.delete(scrutinyDebts).where(eq(scrutinyDebts.id, kept.id))),
    ).toMatch(/scrutiny closed/);
    expect(await run((tx) => tx.insert(scrutinyDebts).values(debt()))).toMatch(/scrutiny closed/);

    const result = (grade: number) => ({
      id: newId('recoveryResult'),
      schoolId: a.school.id,
      debtId: kept.id,
      heldOn: '2027-09-01',
      grade,
      recordedBy: a.teacher.id,
    });
    expect(await run((tx) => tx.insert(recoveryResults).values(result(6)))).toBe('no error');
    expect(await run((tx) => tx.insert(recoveryResults).values(result(7)))).toMatch(
      /recovery_results_debt_unique/,
    );
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(scrutinyDebts),
    );
    expect(seenByB).toEqual([]);
  });

  it('wants a motivation to refuse the admission in September', async () => {
    const outcome = {
      id: newId('deferredOutcome'),
      schoolId: a.school.id,
      scrutinyId,
      studentId: a.student.id,
      outcome: 'not_admitted' as const,
      decidedOn: '2027-09-03',
      recordedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(deferredOutcomes).values(outcome))).toMatch(
      /deferred_outcomes_motivation_check/,
    );
    expect(
      await run((tx) =>
        tx.insert(deferredOutcomes).values({ ...outcome, motivation: 'Carenze non recuperate' }),
      ),
    ).toBe('no error');
  });

  it('approves the minutes once and then takes no more versions', async () => {
    const version = (n: number) => ({
      id: newId('scrutinyMinutes'),
      schoolId: a.school.id,
      scrutinyId,
      version: n,
      body: `Verbale, versione ${n}`,
      createdBy: a.teacher.id,
    });
    const first = version(1);
    expect(await run((tx) => tx.insert(scrutinyMinutes).values(first))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(scrutinyMinutes)
          .set({ body: 'riscritto' })
          .where(eq(scrutinyMinutes.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    const approve = () =>
      run((tx) =>
        tx
          .update(scrutinyMinutes)
          .set({ approvedAt: new Date(), approvedBy: a.teacher.id })
          .where(eq(scrutinyMinutes.id, first.id)),
      );
    expect(await approve()).toBe('no error');
    expect(await approve()).toMatch(/already approved/);
    expect(await run((tx) => tx.insert(scrutinyMinutes).values(version(2)))).toMatch(
      /already approved/,
    );
  });
});
