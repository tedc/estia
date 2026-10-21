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
import { textbookAdoptions } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('textbook adoptions', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants an ISBN-13, a reference for a decision, and is decided once', async () => {
    const adoption = {
      id: newId('textbookAdoption'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      level: 4,
      section: 'B',
      subjectId: a.subject.id,
      kind: 'new_adoption' as const,
      isbn: '9788808182272',
      title: 'Arte nel tempo',
      authors: 'Autori Vari',
      publisher: 'Editore',
      proposedBy: a.teacher.id,
    };
    expect(
      await run((tx) => tx.insert(textbookAdoptions).values({ ...adoption, isbn: '8808182272' })),
    ).toMatch(/textbook_adoptions_isbn_check/);
    await run((tx) => tx.insert(textbookAdoptions).values(adoption));
    expect(
      await run((tx) =>
        tx
          .update(textbookAdoptions)
          .set({ status: 'approved' })
          .where(eq(textbookAdoptions.id, adoption.id)),
      ),
    ).toMatch(/textbook_adoptions_decision_check/);
    const decide = (status: 'approved' | 'rejected') =>
      run((tx) =>
        tx
          .update(textbookAdoptions)
          .set({
            status,
            decidedOn: '2027-05-15',
            decisionReference: 'Delibera n. 12',
            decidedBy: a.teacher.id,
            decidedAt: new Date(),
          })
          .where(eq(textbookAdoptions.id, adoption.id)),
      );
    expect(await decide('approved')).toBe('no error');
    expect(await decide('rejected')).toMatch(/adoption already decided/);
  });
});
