import { newId } from '@registro/domain';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { attachments, memberships, schoolDocuments, teachings, users } from './schema';
import { withTenant } from './tenant';

/** Guards of the security review of 21/10 (0086): what the API checks, the database holds. */
describe.skipIf(!HAS_TEST_DATABASE)('review guards', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const docId = newId('schoolDocument');
  const file = (extra: Partial<typeof attachments.$inferInsert> = {}) => {
    const id = newId('attachment');
    return {
      id,
      schoolId: a.school.id,
      ownerKind: 'school_document' as const,
      ownerId: docId,
      filename: 'programma.pdf',
      contentType: 'application/pdf',
      sizeBytes: 10,
      sha256: 'a'.repeat(64),
      storageKey: `${a.school.id}/${id}`,
      uploadedBy: a.teacher.id,
      ...extra,
    };
  };

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    const teachingId = newId('teaching');
    await dbs.owner.insert(teachings).values({
      id: teachingId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      teacherId: a.teacher.id,
      classGroupId: a.classGroup.id,
      subjectId: a.subject.id,
    });
    await dbs.owner.insert(schoolDocuments).values({
      id: docId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'taught_programme',
      teachingId,
      classGroupId: a.classGroup.id,
      createdBy: a.teacher.id,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('refuses a blank file name', async () => {
    expect(await run((tx) => tx.insert(attachments).values(file({ filename: '   ' })))).toMatch(
      /attachments_text_check/,
    );
  });

  it('freezes the files of an approved document', async () => {
    const draftFile = file();
    expect(await run((tx) => tx.insert(attachments).values(draftFile))).toBe('no error');
    await dbs.owner
      .update(schoolDocuments)
      .set({ status: 'approved', approvedAt: new Date(), approvedBy: a.teacher.id })
      .where(eq(schoolDocuments.id, docId));
    expect(await run((tx) => tx.insert(attachments).values(file()))).toMatch(/act is approved/);
    expect(
      await run((tx) =>
        tx
          .update(attachments)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(attachments.id, draftFile.id)),
      ),
    ).toMatch(/act is approved/);
  });

  it('names only the guardians of the current school without a first access (0088)', async () => {
    const b = await seedSchool(dbs.owner, 'Istituto B');
    const guardian = (school: string) => {
      const id = newId('user');
      return { id, email: `${id}@example.test`, displayName: 'Genitore', school };
    };
    const ofA = guardian(a.school.id);
    const ofB = guardian(b.school.id);
    for (const g of [ofA, ofB]) {
      await dbs.owner
        .insert(users)
        .values({ id: g.id, email: g.email, displayName: g.displayName });
      await dbs.owner
        .insert(memberships)
        .values({ id: newId('membership'), schoolId: g.school, userId: g.id, role: 'guardian' });
    }
    const ids = await withTenant(dbs.app.db, a.school.id, async (tx) =>
      (
        await tx.execute<{ id: string }>(
          sql`select registro_guardians_without_first_access() as id`,
        )
      ).rows.map((r) => r.id),
    );
    expect(ids).toContain(ofA.id);
    expect(ids).not.toContain(ofB.id);
    // Outside a school, nobody.
    const none = await dbs.app.db.execute<{ id: string }>(
      sql`select registro_guardians_without_first_access() as id`,
    );
    expect(none.rows).toEqual([]);
  });
});
