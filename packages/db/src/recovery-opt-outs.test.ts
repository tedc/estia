import { newId } from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { periods, recoveryOptOuts, schools, scrutinies, scrutinyDebts } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('declarations of not using the recovery course (REC-2)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const debtId = newId('scrutinyDebt');
  const run = (work: Parameters<typeof withTenant>[2], school: SeededSchool = a) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const optOut = (declarer = 'guardian') => ({
    id: newId('recoveryOptOut'),
    schoolId: a.school.id,
    debtId,
    declaredOn: '2027-06-15',
    declarer,
    declaredBy: a.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    const periodId = newId('period');
    const scrutinyId = newId('scrutiny');
    await dbs.owner.insert(periods).values({
      id: periodId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'other',
      ordinal: 1,
      name: 'Anno',
      startsOn: '2026-09-14',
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
    await dbs.owner.insert(scrutinyDebts).values({
      id: debtId,
      schoolId: a.school.id,
      scrutinyId,
      studentId: a.student.id,
      subjectId: a.subject.id,
      grade: 5,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one standing declaration per debt, cancelled and never edited nor deleted', async () => {
    const first = optOut();
    expect(await run((tx) => tx.insert(recoveryOptOuts).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(recoveryOptOuts).values(optOut('office')))).toMatch(
      /recovery_opt_outs_debt_unique/,
    );
    expect(await run((tx) => tx.insert(recoveryOptOuts).values(optOut('teacher')))).toMatch(
      /recovery_opt_outs_declarer_check/,
    );
    expect(
      await run((tx) =>
        tx
          .update(recoveryOptOuts)
          .set({ declaredOn: '2027-06-20' })
          .where(eq(recoveryOptOuts.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(recoveryOptOuts).where(eq(recoveryOptOuts.id, first.id))),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(recoveryOptOuts)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(recoveryOptOuts.id, first.id)),
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.insert(recoveryOptOuts).values(optOut()))).toBe('no error');
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(recoveryOptOuts),
    );
    expect(seenByB).toEqual([]);
  });

  it('points only at a debt of its own school', async () => {
    // Withdraw the standing declaration first, so the one-per-debt index does not answer first.
    expect(
      await run((tx) =>
        tx
          .update(recoveryOptOuts)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(and(eq(recoveryOptOuts.debtId, debtId), isNull(recoveryOptOuts.cancelledAt))),
      ),
    ).toBe('no error');
    expect(
      await run(
        (tx) => tx.insert(recoveryOptOuts).values({ ...optOut(), schoolId: b.school.id }),
        b,
      ),
    ).toMatch(/recovery_opt_outs_debt_fk/);
  });

  it('lets the school choose who declares and the deadline', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ recoveryOptOutByAdultStudent: false, recoveryOptOutDeadlineDays: 15 })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ recoveryOptOutDeadlineDays: 0 })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_recovery_opt_out_deadline_check/);
  });
});
