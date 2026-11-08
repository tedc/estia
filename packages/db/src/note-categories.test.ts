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
import { noteCategories, notes } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)("the school's own categories of note", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const category = (school: SeededSchool, label = 'Nota di merito') => ({
    id: newId('noteCategory'),
    schoolId: school.school.id,
    label,
    baseKind: 'didactic' as const,
    position: 0,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's categories to itself, changed and archived but never deleted", async () => {
    const c = category(a);
    expect(await run((tx) => tx.insert(noteCategories).values(c))).toBe('no error');
    expect(await run((tx) => tx.insert(noteCategories).values(category(a, '')))).toMatch(
      /note_categories_label_check/,
    );
    expect(
      await run((tx) =>
        tx
          .update(noteCategories)
          .set({
            label: 'Merito',
            countsForRisk: false,
            visibleToFamily: true,
            position: 1,
            archivedAt: new Date(),
          })
          .where(eq(noteCategories.id, c.id)),
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.update(noteCategories).set({ baseKind: 'disciplinary' }))).toMatch(
      /permission denied/,
    );
    expect(await run((tx) => tx.delete(noteCategories).where(eq(noteCategories.id, c.id)))).toMatch(
      /permission denied/,
    );
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(noteCategories),
    );
    expect(seen).toEqual([]);
  });

  it('lets a note point only at a category of its own school', async () => {
    const other = category(b);
    expect(
      await run(
        (tx) => tx.insert(noteCategories).values(other),
        () => b,
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(notes).values({
          id: newId('note'),
          schoolId: a.school.id,
          classGroupId: a.classGroup.id,
          kind: 'didactic',
          categoryId: other.id,
          date: '2026-11-09',
          text: 'Ha aiutato un compagno in difficoltà',
          authorId: a.teacher.id,
        }),
      ),
    ).toMatch(/notes_category_fk/);
  });
});
