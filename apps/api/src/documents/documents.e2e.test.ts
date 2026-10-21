import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');

/** Teacher documents in versions, the programme drafted from the lessons, the 15 May document. */
describe.skipIf(!HAS_TEST_DATABASE)('teacher documents, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let coordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    coordinator = await addMember(s, 'teacher', 'Prof.ssa Quinta');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.otherClassId,
        subjectId: s.subjectId,
      }),
    );
    await created(
      s.secretary.post(`/classes/${s.otherClassId}/coordinator`, { teacherId: coordinator.userId }),
    );
    for (const [date, topic] of [
      ['2026-09-21', 'Introduzione al corso'],
      ['2026-10-19', 'Il Romanico'],
    ])
      await created(
        s.teacher.client.post('/lessons', {
          classGroupId: s.classId,
          subjectId: s.subjectId,
          date,
          slot: 1,
          topic,
        }),
      );
    ids.teaching = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json()[0].id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('drafts the programme taught from the signed lessons, for its teacher only', async () => {
    expect(
      error(
        await s.otherTeacher.client.post('/documents', {
          kind: 'taught_programme',
          teachingId: ids.teaching,
        }),
      ),
    ).toEqual([403, 'document_access_denied']);
    ids.programme = await created(
      s.teacher.client.post('/documents', { kind: 'taught_programme', teachingId: ids.teaching }),
    );
    const doc = (await s.teacher.client.get(`/documents/${ids.programme}`)).json();
    expect(doc.status).toBe('draft');
    expect(doc.versions[0].body).toContain('- Il Romanico');
    expect(
      error(
        await s.teacher.client.post('/documents', {
          kind: 'taught_programme',
          teachingId: ids.teaching,
        }),
      ),
    ).toEqual([409, 'already_exists']);
  });

  it('goes draft → submitted → returned → approved, then is final', async () => {
    const attach = () =>
      s.teacher.client.postBytes(
        `/attachments?ownerKind=school_document&ownerId=${ids.programme}&filename=programma.pdf`,
        PDF,
      );
    ids.file = await created(attach());
    await created(
      s.teacher.client.post(`/documents/${ids.programme}/versions`, { body: 'Programma rivisto.' }),
    );
    await created(s.teacher.client.post(`/documents/${ids.programme}/submit`, {}));
    expect(
      error(
        await s.teacher.client.post(`/documents/${ids.programme}/versions`, { body: 'Ancora.' }),
      ),
    ).toEqual([422, 'not_a_draft']);
    expect(error(await s.teacher.client.post(`/documents/${ids.programme}/approve`, {}))).toEqual([
      403,
      'document_access_denied',
    ]);
    await created(
      principal.client.post(`/documents/${ids.programme}/return`, { reason: 'Manca il Gotico' }),
    );
    await created(
      s.teacher.client.post(`/documents/${ids.programme}/versions`, {
        body: 'Programma rivisto, con il Gotico.',
      }),
    );
    await created(s.teacher.client.post(`/documents/${ids.programme}/submit`, {}));
    await created(principal.client.post(`/documents/${ids.programme}/approve`, {}));
    expect(
      error(
        await principal.client.post(`/documents/${ids.programme}/return`, {
          reason: 'ripensamento',
        }),
      ),
    ).toEqual([422, 'document_approved']);
    // Its files are part of the act: none added, none withdrawn.
    expect(error(await attach())).toEqual([422, 'act_approved']);
    expect(
      error(await s.teacher.client.post(`/attachments/${ids.file}/withdraw`, { reason: 'errore' })),
    ).toEqual([422, 'act_approved']);
    // Approved, the programme is read by the class and its families.
    const forParent = (await s.parent.client.get(`/documents/${ids.programme}`)).json();
    expect(forParent.versions.map((v: { version: number }) => v.version)).toEqual([1, 2, 3]);
  });

  it('keeps a work plan private to the class staff', async () => {
    const plan = await created(
      s.teacher.client.post('/documents', { kind: 'work_plan', teachingId: ids.teaching }),
    );
    ids.workPlan = plan;
    expect(error(await s.parent.client.get(`/documents/${plan}`))).toEqual([
      403,
      'document_access_denied',
    ]);
    const list = (await s.teacher.client.get(`/classes/${s.classId}/documents`)).json();
    expect(list.map((d: { kind: string }) => d.kind).sort()).toEqual([
      'taught_programme',
      'work_plan',
    ]);
  });

  it('writes the 15 May document of a fifth class by its coordinator', async () => {
    expect(
      error(
        await s.teacher.client.post('/documents', {
          kind: 'may_15_document',
          classGroupId: s.classId,
        }),
      ),
    ).toEqual([400, 'not_a_final_class']);
    expect(
      error(
        await s.teacher.client.post('/documents', {
          kind: 'may_15_document',
          classGroupId: s.otherClassId,
        }),
      ),
    ).toEqual([403, 'document_access_denied']);
    const may = await created(
      coordinator.client.post('/documents', {
        kind: 'may_15_document',
        classGroupId: s.otherClassId,
      }),
    );
    expect((await coordinator.client.get(`/documents/${may}`)).json().versions[0].body).toContain(
      'Obiettivi raggiunti',
    );
    await created(coordinator.client.post(`/documents/${may}/submit`, {}));
    await created(coordinator.client.post(`/documents/${may}/approve`, {}));
  });

  // TEST-1: who must be refused.
  it('refuses submitting and returning a document to a teacher with no part in it', async () => {
    const outsider = await addMember(s, 'teacher', 'Prof. Estraneo');
    expect(error(await outsider.client.post(`/documents/${ids.workPlan}/submit`, {}))).toEqual([
      403,
      'document_access_denied',
    ]);
    await created(s.teacher.client.post(`/documents/${ids.workPlan}/submit`, {}));
    expect(
      error(
        await outsider.client.post(`/documents/${ids.workPlan}/return`, { reason: 'Da rifare' }),
      ),
    ).toEqual([403, 'document_access_denied']);
  });
});
