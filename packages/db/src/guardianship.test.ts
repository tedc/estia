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
import { guardianships, pickupDelegations, schools } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('guardianship and pickup delegations', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants a reason to deny a guardian access', async () => {
    const id = newId('guardianship');
    await dbs.owner.insert(guardianships).values({
      id,
      schoolId: a.school.id,
      studentId: a.student.id,
      userId: a.teacher.id,
      relationship: 'father',
    });
    expect(
      await run((tx) =>
        tx.update(guardianships).set({ accessDenied: true }).where(eq(guardianships.id, id)),
      ),
    ).toMatch(/guardianships_access_denied_check/);
    expect(
      await run((tx) =>
        tx
          .update(guardianships)
          .set({ accessDenied: true, accessDeniedReason: 'Provvedimento del tribunale' })
          .where(eq(guardianships.id, id)),
      ),
    ).toBe('no error');
  });

  it('keeps delegations as acts and in their school', async () => {
    const delegation = {
      id: newId('pickupDelegation'),
      schoolId: a.school.id,
      studentId: a.student.id,
      delegateName: 'Nonna Di Prova',
      identityDocument: 'Carta d’identità CA00000AA',
      validFrom: '2026-10-21',
      grantedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(pickupDelegations).values(delegation))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(pickupDelegations)
          .set({ delegateName: 'Altro' })
          .where(eq(pickupDelegations.id, delegation.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .insert(pickupDelegations)
          .values({ ...delegation, id: newId('pickupDelegation'), studentId: b.student.id }),
      ),
    ).toMatch(/foreign key/);
    expect(
      await run((tx) =>
        tx.update(schools).set({ adultGuardianAccess: 'none' }).where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
