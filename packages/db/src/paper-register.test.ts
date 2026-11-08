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
  classDaySheets,
  classEvents,
  evacuationRollCalls,
  lessonPaperSignatures,
  schools,
} from './schema';
import { withTenant } from './tenant';

/** The class register on paper (HYB-11): hours signed on the sheet, day sheets, roll calls. */
describe.skipIf(!HAS_TEST_DATABASE)('class register on paper', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const mark = (
    school: SeededSchool,
    over: Partial<typeof lessonPaperSignatures.$inferInsert> = {},
  ) => ({
    id: newId('lessonPaperSignature'),
    schoolId: school.school.id,
    classGroupId: school.classGroup.id,
    date: '2026-11-05',
    slot: 2,
    teacherId: school.teacher.id,
    subjectId: school.subject.id,
    recordedBy: school.teacher.id,
    ...over,
  });
  const rollCall = (
    school: SeededSchool,
    over: Partial<typeof evacuationRollCalls.$inferInsert> = {},
  ) => ({
    id: newId('evacuationRollCall'),
    schoolId: school.school.id,
    classGroupId: school.classGroup.id,
    date: '2026-11-05',
    slot: 3,
    calledAt: '10:20',
    source: 'register',
    expectedCount: 2,
    presentStudentIds: ['stu_a'],
    missingStudentIds: ['stu_b'],
    extraStudentIds: [],
    recordedBy: school.teacher.id,
    ...over,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one standing paper signature per hour and teacher, cancelled and never deleted', async () => {
    const first = mark(a);
    expect(await run((tx) => tx.insert(lessonPaperSignatures).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(lessonPaperSignatures).values(mark(a)))).toMatch(
      /lesson_paper_signatures_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(lessonPaperSignatures)
          .set({ slot: 3 })
          .where(eq(lessonPaperSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(lessonPaperSignatures)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(lessonPaperSignatures.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.delete(lessonPaperSignatures).where(eq(lessonPaperSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.insert(lessonPaperSignatures).values(mark(a)))).toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(lessonPaperSignatures),
    );
    expect(seen).toEqual([]);
  });

  it("refuses a paper signature on another school's class or subject", async () => {
    expect(
      await run((tx) =>
        tx.insert(lessonPaperSignatures).values(mark(a, { classGroupId: b.classGroup.id })),
      ),
    ).toMatch(/lesson_paper_signatures_class_group_fk/);
    expect(
      await run((tx) =>
        tx.insert(lessonPaperSignatures).values(mark(a, { slot: 4, subjectId: b.subject.id })),
      ),
    ).toMatch(/lesson_paper_signatures_subject_fk/);
  });

  it('keeps one day sheet per class and day, written once', async () => {
    const sheet = () => ({
      id: newId('classDaySheet'),
      schoolId: a.school.id,
      classGroupId: a.classGroup.id,
      date: '2026-11-05',
      createdBy: a.teacher.id,
    });
    expect(await run((tx) => tx.insert(classDaySheets).values(sheet()))).toBe('no error');
    expect(await run((tx) => tx.insert(classDaySheets).values(sheet()))).toMatch(
      /class_day_sheets_day_unique/,
    );
    expect(
      await run((tx) => tx.delete(classDaySheets).where(eq(classDaySheets.schoolId, a.school.id))),
    ).toMatch(/permission denied/);
  });

  it('keeps one standing roll call per class, day and hour, linked to a drill of the school', async () => {
    const drill = {
      id: newId('classEvent'),
      schoolId: a.school.id,
      classGroupId: a.classGroup.id,
      date: '2026-11-05',
      kind: 'evacuation_drill' as const,
      authorId: a.teacher.id,
    };
    await dbs.owner.insert(classEvents).values(drill);
    const first = rollCall(a, { classEventId: drill.id });
    expect(await run((tx) => tx.insert(evacuationRollCalls).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(evacuationRollCalls).values(rollCall(a)))).toMatch(
      /evacuation_roll_calls_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx.insert(evacuationRollCalls).values(rollCall(a, { slot: 4, source: 'fax' })),
      ),
    ).toMatch(/evacuation_roll_calls_source_check/);
    expect(
      await run((tx) =>
        tx
          .update(evacuationRollCalls)
          .set({ missingStudentIds: [] })
          .where(eq(evacuationRollCalls.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(evacuationRollCalls)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(evacuationRollCalls.id, first.id)),
      ),
    ).toBe('no error');
    const otherDrill = {
      ...drill,
      id: newId('classEvent'),
      schoolId: b.school.id,
      classGroupId: b.classGroup.id,
      authorId: b.teacher.id,
    };
    await dbs.owner.insert(classEvents).values(otherDrill);
    expect(
      await run((tx) =>
        tx.insert(evacuationRollCalls).values(rollCall(a, { classEventId: otherDrill.id })),
      ),
    ).toMatch(/evacuation_roll_calls_class_event_fk/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(evacuationRollCalls),
    );
    expect(seen).toEqual([]);
  });

  it('lets the presidenza choose where hours are signed and who saves the roll call', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ lessonSignatureChannel: 'both', evacuationRollCallChannel: 'register' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
