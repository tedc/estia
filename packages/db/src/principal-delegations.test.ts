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
import { principalDelegations, schools, users } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)("the principal's dated delegations (PERS-5)", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  let principalId: string;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const delegation = (school: SeededSchool, extra: Record<string, unknown> = {}) => ({
    id: newId('principalDelegation'),
    schoolId: school.school.id,
    principalId,
    delegateId: school.teacher.id,
    capability: 'staff_requests.decide_teachers',
    startsOn: '2026-11-01',
    endsOn: '2026-12-31',
    ...extra,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    principalId = newId('user');
    await dbs.owner
      .insert(users)
      .values({ id: principalId, email: `${principalId}@example.test`, displayName: 'Dirigente' });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's delegations to itself, revoked by cancellation and never edited", async () => {
    const d = delegation(a);
    expect(await run((tx) => tx.insert(principalDelegations).values(d))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(principalDelegations).values(delegation(a, { endsOn: '2026-10-01' })),
      ),
    ).toMatch(/principal_delegations_dates_check/);
    expect(
      await run((tx) =>
        tx.insert(principalDelegations).values(delegation(a, { capability: 'presidenza' })),
      ),
    ).toMatch(/principal_delegations_capability_check/);
    expect(
      await run((tx) =>
        tx
          .update(principalDelegations)
          .set({ endsOn: '2027-06-30' })
          .where(eq(principalDelegations.id, d.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(principalDelegations)
          .set({ cancelledAt: new Date(), cancelledBy: principalId, cancellationReason: 'Revoca' })
          .where(eq(principalDelegations.id, d.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.delete(principalDelegations).where(eq(principalDelegations.id, d.id))),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(principalDelegations),
    );
    expect(seen).toEqual([]);
  });

  it('lets the school choose who may receive a delegation, among the presidenza only', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            delegateRoles: ['vice_principal', 'ds_collaborator'],
            delegationProtocolRequired: true,
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ delegateRoles: ['teacher'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_delegate_roles_check/);
  });
});
