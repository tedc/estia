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
import { textbookActivationCodes, textbookAdoptions } from './schema';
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
    // TXT-2: the digital link changes after the decision, nothing else does.
    const link = (digitalUrl: string | null) =>
      run((tx) =>
        tx
          .update(textbookAdoptions)
          .set({ digitalUrl })
          .where(eq(textbookAdoptions.id, adoption.id)),
      );
    expect(await link('https://editore.example/arte')).toBe('no error');
    expect(await link('http://editore.example/arte')).toMatch(
      /textbook_adoptions_digital_url_check/,
    );
    expect(await link(null)).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(textbookAdoptions)
          .set({ title: 'Altro', digitalUrl: 'https://editore.example/altro' })
          .where(eq(textbookAdoptions.id, adoption.id)),
      ),
    ).toMatch(/permission denied|adoption already decided/);
  });

  it("keeps each student's activation codes in the school, changed and removed", async () => {
    const b = await seedSchool(dbs.owner, 'Istituto B');
    const adoptionId = newId('textbookAdoption');
    await dbs.owner.insert(textbookAdoptions).values({
      id: adoptionId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      level: 4,
      section: 'B',
      subjectId: a.subject.id,
      kind: 'confirmation',
      isbn: '9780306406157',
      title: 'Atlante',
      authors: 'Autori Vari',
      publisher: 'Editore',
      proposedBy: a.teacher.id,
    });
    const code = {
      id: newId('textbookActivationCode'),
      schoolId: a.school.id,
      studentId: a.student.id,
      adoptionId,
      code: 'AB12-CD34',
      savedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(textbookActivationCodes).values(code))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(textbookActivationCodes).values({ ...code, id: newId('textbookActivationCode') }),
      ),
    ).toMatch(/textbook_activation_codes_unique/);
    expect(
      await run((tx) =>
        tx
          .insert(textbookActivationCodes)
          .values({ ...code, id: newId('textbookActivationCode'), studentId: b.student.id }),
      ),
    ).toMatch(/textbook_activation_codes_student_fk/);
    expect(
      await run((tx) =>
        tx
          .update(textbookActivationCodes)
          .set({ code: 'EF56', updatedAt: new Date() })
          .where(eq(textbookActivationCodes.id, code.id)),
      ),
    ).toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(textbookActivationCodes),
    );
    expect(seen).toEqual([]);
    expect(
      await run((tx) =>
        tx.delete(textbookActivationCodes).where(eq(textbookActivationCodes.id, code.id)),
      ),
    ).toBe('no error');
  });
});
