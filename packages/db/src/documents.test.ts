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
import { documentVersions, schoolDocuments, teachings } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('teacher documents', () => {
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

  it('takes versions only as a draft and is final once approved', async () => {
    const teachingId = newId('teaching');
    await dbs.owner.insert(teachings).values({
      id: teachingId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      teacherId: a.teacher.id,
      classGroupId: a.classGroup.id,
      subjectId: a.subject.id,
    });
    const doc = {
      id: newId('schoolDocument'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'work_plan' as const,
      teachingId,
      classGroupId: a.classGroup.id,
      createdBy: a.teacher.id,
    };
    expect(
      await run((tx) => tx.insert(schoolDocuments).values({ ...doc, teachingId: null })),
    ).toMatch(/school_documents_scope_check/);
    await run((tx) => tx.insert(schoolDocuments).values(doc));
    const version = (n: number) => ({
      id: newId('documentVersion'),
      schoolId: a.school.id,
      documentId: doc.id,
      version: n,
      body: `Testo ${n}`,
      createdBy: a.teacher.id,
    });
    expect(await run((tx) => tx.insert(documentVersions).values(version(1)))).toBe('no error');
    await run((tx) =>
      tx.update(schoolDocuments).set({ status: 'submitted' }).where(eq(schoolDocuments.id, doc.id)),
    );
    expect(await run((tx) => tx.insert(documentVersions).values(version(2)))).toMatch(
      /not a draft/,
    );
    await run((tx) =>
      tx
        .update(schoolDocuments)
        .set({ status: 'approved', approvedAt: new Date(), approvedBy: a.teacher.id })
        .where(eq(schoolDocuments.id, doc.id)),
    );
    expect(
      await run((tx) =>
        tx
          .update(schoolDocuments)
          .set({ status: 'draft', approvedAt: null, approvedBy: null })
          .where(eq(schoolDocuments.id, doc.id)),
      ),
    ).toMatch(/document approved/);
    expect(
      await run((tx) => tx.insert(schoolDocuments).values({ ...doc, id: newId('schoolDocument') })),
    ).toMatch(/school_documents_teaching_unique/);
  });
});
