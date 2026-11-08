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
import { lessons, lessonTopicRevisions, schools } from './schema';
import { withTenant } from './tenant';

/** REG-3: the topic of a lesson is corrected, the previous text kept, never rewritten. */
describe.skipIf(!HAS_TEST_DATABASE)('lesson topic revisions', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const lessonOf = (school: SeededSchool) => ({
    id: newId('lesson'),
    schoolId: school.school.id,
    classGroupId: school.classGroup.id,
    subjectId: school.subject.id,
    date: '2026-11-06',
    slot: 1,
    topic: 'Il Partenone',
  });
  const revisionOf = (lessonId: string, previousTopic = 'Il Partenone') => ({
    id: newId('lessonTopicRevision'),
    schoolId: a.school.id,
    lessonId,
    previousTopic,
    revisedBy: a.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('opens corrections only on the day of the lesson until the school chooses', async () => {
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select({ days: schools.topicCorrectionDays }).from(schools),
    );
    expect(row?.days).toBe(0);
    expect(
      await run((tx) =>
        tx.update(schools).set({ topicCorrectionDays: 2 }).where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ topicCorrectionDays: 31 }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_topic_correction_days_check/);
  });

  it('corrects the topic only with the previous text kept in the same transaction', async () => {
    const lesson = lessonOf(a);
    await dbs.owner.insert(lessons).values(lesson);
    expect(
      await run((tx) =>
        tx.update(lessons).set({ topic: 'Senza traccia' }).where(eq(lessons.id, lesson.id)),
      ),
    ).toMatch(/previous topic/);
    expect(
      await run(async (tx) => {
        await tx.insert(lessonTopicRevisions).values(revisionOf(lesson.id));
        await tx
          .update(lessons)
          .set({ topic: 'Il Partenone e l’Eretteo' })
          .where(eq(lessons.id, lesson.id));
      }),
    ).toBe('no error');
    const kept = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(lessonTopicRevisions).where(eq(lessonTopicRevisions.lessonId, lesson.id)),
    );
    expect(kept.map((r) => r.previousTopic)).toEqual(['Il Partenone']);
  });

  it('never rewrites the rest of the lesson nor a kept version', async () => {
    const lesson = lessonOf(a);
    await dbs.owner.insert(lessons).values(lesson);
    const revision = revisionOf(lesson.id);
    expect(await run((tx) => tx.insert(lessonTopicRevisions).values(revision))).toBe('no error');
    expect(
      await run((tx) => tx.update(lessons).set({ slot: 2 }).where(eq(lessons.id, lesson.id))),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(lessonTopicRevisions)
          .set({ previousTopic: 'Riscritto' })
          .where(eq(lessonTopicRevisions.id, revision.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(lessonTopicRevisions).where(eq(lessonTopicRevisions.id, revision.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('keeps the versions of a school to that school', async () => {
    const theirs = lessonOf(b);
    await dbs.owner.insert(lessons).values(theirs);
    expect(
      await run((tx) => tx.insert(lessonTopicRevisions).values(revisionOf(theirs.id))),
    ).toMatch(/lesson_topic_revisions_lesson_fk/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(lessonTopicRevisions),
    );
    expect(seen.filter((r) => r.schoolId === a.school.id)).toEqual([]);
  });
});
