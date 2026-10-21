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
import { attachments, schoolDocuments, teachings } from './schema';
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
});
