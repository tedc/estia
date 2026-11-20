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
import { campuses, coverSheetLinks, coverSupervisions, schools, teachings } from './schema';
import { withTenant } from './tenant';

const HASH = (c: string) => c.repeat(64);

/** The day's cover sheet of the ATA personnel (SUB-9): links per plesso and «vigilata da me». */
describe.skipIf(!HAS_TEST_DATABASE)('cover sheet links and supervisions', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  let campusA: string;
  let campusB: string;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const campusOf = async (school: SeededSchool) => {
    const id = newId('campus');
    await dbs.owner.insert(campuses).values({ id, schoolId: school.school.id, name: 'Centrale' });
    return id;
  };
  const teachingOf = async (school: SeededSchool) => {
    const id = newId('teaching');
    await dbs.owner.insert(teachings).values({
      id,
      schoolId: school.school.id,
      schoolYearId: school.year.id,
      teacherId: school.teacher.id,
      classGroupId: school.classGroup.id,
      subjectId: school.subject.id,
    });
    return id;
  };

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    campusA = await campusOf(a);
    campusB = await campusOf(b);
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one standing link per plesso, only its hash, cancelled and never deleted', async () => {
    const first = {
      id: newId('coverSheetLink'),
      schoolId: a.school.id,
      campusId: campusA,
      codeHash: HASH('a'),
      createdBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(coverSheetLinks).values(first))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(coverSheetLinks)
          .values({ ...first, id: newId('coverSheetLink'), codeHash: HASH('b') }),
      ),
    ).toMatch(/cover_sheet_links_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .insert(coverSheetLinks)
          .values({ ...first, id: newId('coverSheetLink'), codeHash: 'not-a-hash' }),
      ),
    ).toMatch(/cover_sheet_links_code_hash_check/);
    expect(
      await run((tx) =>
        tx
          .update(coverSheetLinks)
          .set({ codeHash: HASH('c') })
          .where(eq(coverSheetLinks.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(coverSheetLinks)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'nuovo' })
          .where(eq(coverSheetLinks.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.delete(coverSheetLinks).where(eq(coverSheetLinks.id, first.id))),
    ).toMatch(/permission denied/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(coverSheetLinks)),
    ).toEqual([]);
  });

  it("refuses a link to another school's plesso", async () => {
    expect(
      await run((tx) =>
        tx.insert(coverSheetLinks).values({
          id: newId('coverSheetLink'),
          schoolId: a.school.id,
          campusId: campusB,
          codeHash: HASH('d'),
          createdBy: a.teacher.id,
        }),
      ),
    ).toMatch(/cover_sheet_links_campus_fk/);
  });

  it('keeps one standing «vigilata da me» per hour, taken back and never deleted', async () => {
    const teachingId = await teachingOf(a);
    const mark = () => ({
      id: newId('coverSupervision'),
      schoolId: a.school.id,
      classGroupId: a.classGroup.id,
      teachingId,
      date: '2026-11-05',
      slot: 2,
      supervisedBy: a.teacher.id,
    });
    const first = mark();
    expect(await run((tx) => tx.insert(coverSupervisions).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(coverSupervisions).values(mark()))).toMatch(
      /cover_supervisions_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx.update(coverSupervisions).set({ slot: 3 }).where(eq(coverSupervisions.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(coverSupervisions).where(eq(coverSupervisions.id, first.id))),
    ).toMatch(/permission denied/);
    const other = await teachingOf(b);
    expect(
      await run((tx) =>
        tx.insert(coverSupervisions).values({ ...mark(), teachingId: other, slot: 4 }),
      ),
    ).toMatch(/cover_supervisions_teaching_fk/);
  });

  it("keeps each school's links and marks to itself", async () => {
    const teachingId = await teachingOf(a);
    const mark = {
      id: newId('coverSupervision'),
      schoolId: a.school.id,
      classGroupId: a.classGroup.id,
      teachingId,
      date: '2026-11-06',
      slot: 1,
      supervisedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(coverSupervisions).values(mark))).toBe('no error');
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(coverSupervisions)),
    ).toEqual([]);
    expect(await dbs.app.db.select().from(coverSupervisions)).toEqual([]);
    expect(await dbs.app.db.select().from(coverSheetLinks)).toEqual([]);
    // Written from school B's transaction with school A's id: refused by the policy.
    expect(
      await run(
        (tx) => tx.insert(coverSupervisions).values({ ...mark, id: newId('coverSupervision') }),
        () => b,
      ),
    ).toMatch(/row-level security/);
    expect(
      await run(
        (tx) =>
          tx.insert(coverSheetLinks).values({
            id: newId('coverSheetLink'),
            schoolId: a.school.id,
            campusId: campusA,
            codeHash: HASH('e'),
            createdBy: a.teacher.id,
          }),
        () => b,
      ),
    ).toMatch(/row-level security/);
  });

  it("lets the app change the school's choice on the sheet", async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ coverSheetScope: 'school', coverSheetSupervision: true })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
