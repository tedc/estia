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
 * TXT-4: the school's choices on publishing its adopted books are on `schools`, changed by the
 * app (column grants), for its own school only, with a known separator.
 */
describe.skipIf(!HAS_TEST_DATABASE)('the publication of the adopted books', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const choices = {
    published: schools.textbookPublicLists,
    prices: schools.textbookPublicPrices,
    recommended: schools.textbookPublicRecommended,
    separator: schools.textbookExportSeparator,
  };
  const read = (school: SeededSchool) =>
    withTenant(dbs.app.db, school.school.id, (tx) => tx.select(choices).from(schools));
  const write = (separator: string, school: SeededSchool = a) =>
    databaseErrorOf(
      withTenant(dbs.app.db, school.school.id, (tx) =>
        tx
          .update(schools)
          .set({
            textbookPublicLists: false,
            textbookPublicPrices: false,
            textbookPublicRecommended: false,
            textbookExportSeparator: separator,
          })
          .where(eq(schools.id, a.school.id)),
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

  it('publishes everything with `;` at first, and keeps the school’s choices', async () => {
    expect(await read(a)).toEqual([
      { published: true, prices: true, recommended: true, separator: 'semicolon' },
    ]);
    expect(await write('pipe')).toMatch(/schools_textbook_export_separator_check/);
    expect(await write('tab')).toBe('no error');
    expect(await read(a)).toEqual([
      { published: false, prices: false, recommended: false, separator: 'tab' },
    ]);
  });

  it('is never changed by another school', async () => {
    expect(await write('comma', b)).toBe('no error');
    expect((await read(a))[0]?.separator).toBe('tab');
    expect((await read(b))[0]?.separator).toBe('semicolon');
  });
});
