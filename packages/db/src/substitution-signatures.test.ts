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
  substitutionPaperSignatures,
  substitutionSheets,
  substitutions,
  teachings,
} from './schema';
import { withTenant } from './tenant';

/** Supplenze between paper and register (SUB-7): the paper marks and the day's sheets. */
describe.skipIf(!HAS_TEST_DATABASE)('substitutions signed on paper', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const substitutionOf = async (school: SeededSchool) => {
    const teachingId = newId('teaching');
    await dbs.owner.insert(teachings).values({
      id: teachingId,
      schoolId: school.school.id,
      schoolYearId: school.year.id,
      teacherId: school.teacher.id,
      classGroupId: school.classGroup.id,
      subjectId: school.subject.id,
    });
    const id = newId('substitution');
    await dbs.owner.insert(substitutions).values({
      id,
      schoolId: school.school.id,
      classGroupId: school.classGroup.id,
      teachingId,
      date: '2026-10-21',
      slot: 2,
      substituteId: school.teacher.id,
      authorisedBy: school.teacher.id,
    });
    return id;
  };
  const mark = (school: SeededSchool, substitutionId: string) => ({
    id: newId('substitutionPaperSignature'),
    schoolId: school.school.id,
    substitutionId,
    recordedBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one standing paper mark per substitution, cancelled and never deleted', async () => {
    const substitutionId = await substitutionOf(a);
    const first = mark(a, substitutionId);
    expect(await run((tx) => tx.insert(substitutionPaperSignatures).values(first))).toBe(
      'no error',
    );
    expect(
      await run((tx) => tx.insert(substitutionPaperSignatures).values(mark(a, substitutionId))),
    ).toMatch(/substitution_paper_signatures_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .update(substitutionPaperSignatures)
          .set({ recordedBy: a.teacher.id })
          .where(eq(substitutionPaperSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(substitutionPaperSignatures)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(substitutionPaperSignatures.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.delete(substitutionPaperSignatures).where(eq(substitutionPaperSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    // Cancelled, a new mark may be written.
    expect(
      await run((tx) => tx.insert(substitutionPaperSignatures).values(mark(a, substitutionId))),
    ).toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(substitutionPaperSignatures),
    );
    expect(seen).toEqual([]);
  });

  it("refuses a paper mark on another school's substitution", async () => {
    const other = await substitutionOf(b);
    expect(
      await run((tx) => tx.insert(substitutionPaperSignatures).values(mark(a, other))),
    ).toMatch(/substitution_paper_signatures_substitution_fk/);
  });

  it('keeps one sheet per school and day, to each school its own', async () => {
    const sheet = (school: SeededSchool) => ({
      id: newId('substitutionSheet'),
      schoolId: school.school.id,
      date: '2026-10-21',
      createdBy: school.teacher.id,
    });
    expect(await run((tx) => tx.insert(substitutionSheets).values(sheet(a)))).toBe('no error');
    expect(await run((tx) => tx.insert(substitutionSheets).values(sheet(a)))).toMatch(
      /substitution_sheets_day_unique/,
    );
    expect(
      await run(
        (tx) => tx.insert(substitutionSheets).values(sheet(b)),
        () => b,
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.delete(substitutionSheets).where(eq(substitutionSheets.schoolId, a.school.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('lets the presidenza choose paper, register or both', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ substitutionAcknowledgement: 'paper', substitutionLessonSignature: 'register' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
