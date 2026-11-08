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

/**
 * PROT-7: the codes of the segnatura di protocollo (IPA, AOO, register) on `schools`. Empty at
 * first, written by the app as codes only, and only on the school of the transaction.
 */
describe.skipIf(!HAS_TEST_DATABASE)('the codes of the segnatura di protocollo', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const codes = (school: SeededSchool) =>
    withTenant(dbs.app.db, school.school.id, (tx) =>
      tx
        .select({
          ipa: schools.protocolIpaCode,
          aoo: schools.protocolAooCode,
          register: schools.protocolRegisterCode,
        })
        .from(schools),
    );
  const write = (
    values: Partial<typeof schools.$inferInsert>,
    school: SeededSchool = a,
    target: SeededSchool = a,
  ) =>
    databaseErrorOf(
      withTenant(dbs.app.db, school.school.id, (tx) =>
        tx.update(schools).set(values).where(eq(schools.id, target.school.id)),
      ),
    );

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('starts without codes: no segnatura with invented codes', async () => {
    expect(await codes(a)).toEqual([{ ipa: null, aoo: null, register: null }]);
  });

  it('takes codes only, IPA in lower case, AOO and register in upper case', async () => {
    expect(await write({ protocolIpaCode: 'ISTSC_X' })).toMatch(/schools_protocol_codes_check/);
    expect(await write({ protocolAooCode: 'aoo 1' })).toMatch(/schools_protocol_codes_check/);
    expect(await write({ protocolRegisterCode: '' })).toMatch(/schools_protocol_codes_check/);
    expect(
      await write({
        protocolIpaCode: 'istsc_fiis01200x',
        protocolAooCode: 'AOO_FIIS01200X',
        protocolRegisterCode: 'REG_PROT',
      }),
    ).toBe('no error');
    expect(await codes(a)).toEqual([
      { ipa: 'istsc_fiis01200x', aoo: 'AOO_FIIS01200X', register: 'REG_PROT' },
    ]);
  });

  it('never writes the codes of another school', async () => {
    await write({ protocolIpaCode: 'istsc_altra' }, b, a);
    expect((await codes(a))[0]?.ipa).toBe('istsc_fiis01200x');
    expect(await codes(b)).toEqual([{ ipa: null, aoo: null, register: null }]);
  });
});
