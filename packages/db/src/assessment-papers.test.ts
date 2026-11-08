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
import { assessments, attachments, schools } from './schema';
import { withTenant } from './tenant';

/** PRV-1: the paper of an assessment, released once to the class; the school's choice. */
describe.skipIf(!HAS_TEST_DATABASE)('papers of assessments', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const assessmentId = newId('assessment');

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await dbs.owner.insert(assessments).values({
      id: assessmentId,
      schoolId: a.school.id,
      classGroupId: a.classGroup.id,
      subjectId: a.subject.id,
      teacherId: a.teacher.id,
      date: '2026-11-10',
      kind: 'written',
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('releases from the day after until the school chooses, and lets it choose', async () => {
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx
        .select({
          release: schools.assessmentPaperRelease,
          colleagues: schools.assessmentPaperClassTeachersRead,
        })
        .from(schools),
    );
    expect(row).toEqual({ release: 'day_after', colleagues: false });
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ assessmentPaperRelease: 'never', assessmentPaperClassTeachersRead: true })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });

  it('records who released the paper and when, both or neither', async () => {
    expect(
      await run((tx) =>
        tx
          .update(assessments)
          .set({ papersReleasedAt: new Date() })
          .where(eq(assessments.id, assessmentId)),
      ),
    ).toMatch(/assessments_papers_released_check/);
    expect(
      await run((tx) =>
        tx
          .update(assessments)
          .set({ papersReleasedAt: new Date(), papersReleasedBy: a.teacher.id })
          .where(eq(assessments.id, assessmentId)),
      ),
    ).toBe('no error');
    // The release is an act: it is neither rewritten nor taken back.
    expect(
      await run((tx) =>
        tx
          .update(assessments)
          .set({ papersReleasedAt: new Date(Date.now() + 60_000), papersReleasedBy: a.teacher.id })
          .where(eq(assessments.id, assessmentId)),
      ),
    ).toMatch(/papers already released/);
    expect(
      await run((tx) =>
        tx
          .update(assessments)
          .set({ papersReleasedAt: null, papersReleasedBy: null })
          .where(eq(assessments.id, assessmentId)),
      ),
    ).toMatch(/papers already released/);
    // The date of a planned test is never rewritten.
    expect(
      await run((tx) =>
        tx.update(assessments).set({ date: '2026-11-01' }).where(eq(assessments.id, assessmentId)),
      ),
    ).toMatch(/permission denied/);
  });

  it('keeps the paper of a school away from another school', async () => {
    expect(
      await run((tx) =>
        tx.insert(attachments).values({
          id: newId('attachment'),
          schoolId: a.school.id,
          ownerKind: 'assessment',
          ownerId: assessmentId,
          filename: 'frazioni.json',
          contentType: 'application/json',
          sizeBytes: 10,
          sha256: 'a'.repeat(64),
          storageKey: `${a.school.id}/paper`,
          uploadedBy: a.teacher.id,
        }),
      ),
    ).toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(attachments).where(eq(attachments.ownerId, assessmentId)),
    );
    expect(seen).toEqual([]);
  });
});
