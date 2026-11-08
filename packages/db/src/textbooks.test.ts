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
import {
  schools,
  textbookActivationCodes,
  textbookAdoptions,
  textbookCapMotivations,
} from './schema';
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

  it('keeps the format of a book, printed with digital content unless said otherwise', async () => {
    const id = newId('textbookAdoption');
    await run((tx) =>
      tx.insert(textbookAdoptions).values({
        id,
        schoolId: a.school.id,
        schoolYearId: a.year.id,
        level: 2,
        section: 'A',
        subjectId: a.subject.id,
        kind: 'new_adoption',
        isbn: '9780131103627',
        title: 'Digitale',
        authors: 'Autori Vari',
        publisher: 'Editore',
        proposedBy: a.teacher.id,
      }),
    );
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(textbookAdoptions).where(eq(textbookAdoptions.id, id)),
    );
    expect(row?.format).toBe('print_with_digital');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ textbookMixedReductionPercent: 5, textbookDigitalReductionPercent: 25 })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ textbookDigitalReductionPercent: 101 })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_textbook_reductions_check/);
  });

  it('keeps one motivated deliberation per year of course and course, annulled not deleted', async () => {
    const b = await seedSchool(dbs.owner, 'Istituto B');
    const motivation = (school: SeededSchool) => ({
      id: newId('textbookCapMotivation'),
      schoolId: school.school.id,
      schoolYearId: school.year.id,
      level: 1,
      motivation: 'Nuovo testo di laboratorio per tutte le prime.',
      reference: 'Delibera n. 4 del 15/05/2027',
      recordedBy: school.teacher.id,
    });
    const first = motivation(a);
    expect(await run((tx) => tx.insert(textbookCapMotivations).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(textbookCapMotivations).values(motivation(a)))).toMatch(
      /textbook_cap_motivations_unique/,
    );
    expect(
      await run((tx) => tx.insert(textbookCapMotivations).values({ ...motivation(a), level: 6 })),
    ).toMatch(/textbook_cap_motivations_level_check/);
    // Another school's year cannot be named.
    expect(
      await run((tx) =>
        tx.insert(textbookCapMotivations).values({ ...motivation(a), schoolYearId: b.year.id }),
      ),
    ).toMatch(/textbook_cap_motivations_school_year_fk/);
    expect(
      await run((tx) =>
        tx
          .update(textbookCapMotivations)
          .set({ motivation: 'Riscritta' })
          .where(eq(textbookCapMotivations.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(textbookCapMotivations)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(textbookCapMotivations.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.delete(textbookCapMotivations).where(eq(textbookCapMotivations.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    // Annulled, a new one can be recorded; the other school sees none of them.
    expect(await run((tx) => tx.insert(textbookCapMotivations).values(motivation(a)))).toBe(
      'no error',
    );
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(textbookCapMotivations),
    );
    expect(seen).toEqual([]);
  });
});
