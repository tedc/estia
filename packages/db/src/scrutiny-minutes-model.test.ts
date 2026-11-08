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
import { schools } from './schema';
import { withTenant } from './tenant';

/** CONF-10: the school's model of the minutes of a scrutinio, a pair of columns of `schools`. */
describe.skipIf(!HAS_TEST_DATABASE)("the school's model of the scrutiny minutes", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('starts empty (the register’s suggestion) and is changed by the school only', async () => {
    const [before] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx
        .select({
          template: schools.scrutinyMinutesTemplate,
          labels: schools.scrutinyMinutesLabels,
        })
        .from(schools),
    );
    expect(before).toEqual({ template: null, labels: null });
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, a.school.id, (tx) =>
          tx
            .update(schools)
            .set({
              scrutinyMinutesTemplate: 'Classe {className}\n{students}',
              scrutinyMinutesLabels: { undecided: 'in attesa' },
            })
            .where(eq(schools.id, a.school.id)),
        ),
      ),
    ).toBe('no error');
    // From another school the row of A is not visible: nothing changes.
    await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx
        .update(schools)
        .set({ scrutinyMinutesTemplate: '{students}' })
        .where(eq(schools.id, a.school.id)),
    );
    const [after] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select({ template: schools.scrutinyMinutesTemplate }).from(schools),
    );
    expect(after?.template).toBe('Classe {className}\n{students}');
  });
});
