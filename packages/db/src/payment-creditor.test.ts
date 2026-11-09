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

/** The school as creditor on its pagoPA notices (PAG-3): four columns of schools. */
describe.skipIf(!HAS_TEST_DATABASE)('creditor of the pagoPA notices', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('starts unset and is written by the app, checked by the database', async () => {
    const [row] = await dbs.owner.select().from(schools).where(eq(schools.id, a.school.id));
    expect(row?.paymentCreditorTaxCode).toBeNull();
    expect(row?.paymentCreditorName).toBeNull();
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            paymentCreditorName: 'IIS A',
            paymentCreditorTaxCode: '80012345678',
            paymentCbillCode: 'AB12C',
            paymentCreditorInfo: 'Ufficio contabilità',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ paymentCreditorTaxCode: '8001234567' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_payment_creditor_check/);
    expect(
      await run((tx) =>
        tx.update(schools).set({ paymentCbillCode: 'ab12c' }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_payment_creditor_check/);
  });

  it('never shows or changes the creditor of another school', async () => {
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select({ taxCode: schools.paymentCreditorTaxCode }).from(schools),
    );
    expect(seen).toEqual([{ taxCode: null }]);
    await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx
        .update(schools)
        .set({ paymentCreditorTaxCode: '99999999999' })
        .where(eq(schools.id, a.school.id)),
    );
    const [row] = await dbs.owner.select().from(schools).where(eq(schools.id, a.school.id));
    expect(row?.paymentCreditorTaxCode).toBe('80012345678');
  });
});
