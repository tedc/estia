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
import { classEvents, classExitPaperVistos, schools } from './schema';
import { withTenant } from './tenant';

/** «Visto sul diario» of a class's early exit (SUB-10): a paper record of HYB-1. */
describe.skipIf(!HAS_TEST_DATABASE)('visto on the diary of a class early exit', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const exitOf = async (school: SeededSchool) => {
    const id = newId('classEvent');
    await dbs.owner.insert(classEvents).values({
      id,
      schoolId: school.school.id,
      classGroupId: school.classGroup.id,
      date: '2026-11-24',
      kind: 'early_exit',
      fromSlot: 5,
      toSlot: 5,
      authorId: school.teacher.id,
    });
    return id;
  };
  const visto = (school: SeededSchool, classEventId: string) => ({
    id: newId('classExitPaperVisto'),
    schoolId: school.school.id,
    classEventId,
    studentId: school.student.id,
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

  it('keeps one standing visto per exit and student, cancelled and never deleted', async () => {
    const exitId = await exitOf(a);
    const first = visto(a, exitId);
    expect(await run((tx) => tx.insert(classExitPaperVistos).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(classExitPaperVistos).values(visto(a, exitId)))).toMatch(
      /class_exit_paper_vistos_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(classExitPaperVistos)
          .set({ recordedBy: a.teacher.id })
          .where(eq(classExitPaperVistos.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(classExitPaperVistos)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(classExitPaperVistos.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(classExitPaperVistos)
          .set({ cancelledAt: null, cancelledBy: null, cancellationReason: null })
          .where(eq(classExitPaperVistos.id, first.id)),
      ),
    ).not.toBe('no error');
    expect(
      await run((tx) =>
        tx.delete(classExitPaperVistos).where(eq(classExitPaperVistos.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.insert(classExitPaperVistos).values(visto(a, exitId)))).toBe(
      'no error',
    );
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(classExitPaperVistos),
    );
    expect(seen).toEqual([]);
  });

  it("refuses a visto on another school's exit or student", async () => {
    const other = await exitOf(b);
    expect(await run((tx) => tx.insert(classExitPaperVistos).values(visto(a, other)))).toMatch(
      /class_exit_paper_vistos_class_event_fk/,
    );
    const mine = await exitOf(a);
    expect(
      await run((tx) =>
        tx.insert(classExitPaperVistos).values({ ...visto(a, mine), studentId: b.student.id }),
      ),
    ).toMatch(/class_exit_paper_vistos_student_fk/);
  });

  it('lets the presidenza choose whether minors need the visto and where', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            classExitVistoRequired: false,
            classExitVistoChannel: 'paper',
            classExitWithoutVisto: 'warn',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
