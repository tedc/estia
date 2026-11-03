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
import { compensationFunds, compensationLines, compensationVariations } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('the MOF budget', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const fund = () => ({
    id: newId('compensationFund'),
    schoolId: a.school.id,
    schoolYearId: a.year.id,
    kind: 'school_fund' as const,
    title: 'FIS',
    amountCents: 4_000_000,
    recordedBy: a.teacher.id,
  });
  const line = (fundId: string) => ({
    id: newId('compensationLine'),
    schoolId: a.school.id,
    fundId,
    title: 'Coordinatori di classe',
    basis: 'hourly' as const,
    hours: 10,
    hourlyRateCents: 1750,
    amountCents: 17_500,
    recordedBy: a.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('checks the amount of a line against hours and rate, or a lump sum alone', async () => {
    const f = fund();
    expect(await run((tx) => tx.insert(compensationFunds).values(f))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(compensationLines).values({ ...line(f.id), amountCents: 17_000 }),
      ),
    ).toMatch(/compensation_lines_amount_check/);
    expect(
      await run((tx) =>
        tx.insert(compensationLines).values({ ...line(f.id), basis: 'lump_sum' as const }),
      ),
    ).toMatch(/compensation_lines_amount_check/);
    expect(
      await run((tx) =>
        tx.insert(compensationVariations).values({
          id: newId('compensationVariation'),
          schoolId: a.school.id,
          fundId: f.id,
          deltaCents: 0,
          reason: 'Nulla',
          recordedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/compensation_variations_delta_check/);
    expect(
      await run((tx) => tx.insert(compensationFunds).values({ ...fund(), amountCents: -1 })),
    ).toMatch(/compensation_funds_amount_check/);
  });

  it('is cancelled once, never edited nor deleted, and stays inside the school', async () => {
    const f = fund();
    const l = line(f.id);
    expect(await run((tx) => tx.insert(compensationFunds).values(f))).toBe('no error');
    expect(await run((tx) => tx.insert(compensationLines).values(l))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(compensationFunds).set({ amountCents: 1 }).where(eq(compensationFunds.id, f.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(compensationLines).where(eq(compensationLines.id, l.id))),
    ).toMatch(/permission denied/);
    const cancel = () =>
      run((tx) =>
        tx
          .update(compensationLines)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(compensationLines.id, l.id)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).toMatch(/already cancelled/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(compensationFunds)),
    ).toEqual([]);
    expect(
      await run((tx) =>
        tx.insert(compensationFunds).values({ ...fund(), schoolYearId: b.year.id }),
      ),
    ).toMatch(/compensation_funds_school_year_fk/);
    expect(
      await run(
        (tx) => tx.insert(compensationLines).values({ ...line(f.id), schoolId: b.school.id }),
        () => b,
      ),
    ).toMatch(/compensation_lines_fund_fk/);
  });
});
