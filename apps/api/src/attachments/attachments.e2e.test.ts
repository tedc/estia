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

/** Files attached to an act: the act's permission, the real type, limits, audited downloads. */
describe.skipIf(!HAS_TEST_DATABASE)('attachments, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let stranger: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const upload = (who: 'teacher' | 'parent', query: string, body: Buffer) =>
    (who === 'teacher' ? s.teacher.client : s.parent.client).postBytes(
      `/attachments?${query}`,
      body,
    );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    stranger = await addMember(s, 'guardian', 'Altro genitore');
    ids.communication = (
      await s.teacher.client.post('/communications', {
        title: 'Uscita al museo',
        body: 'In allegato il programma.',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      })
    ).json().id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is attached by the author, with the type read from the content', async () => {
    const query = `ownerKind=communication&ownerId=${ids.communication}&filename=..%2F..%2Fprogramma.pdf`;
    expect(error(await upload('parent', query, PDF))).toEqual([403, 'attachment_access_denied']);
    expect(error(await upload('teacher', query, Buffer.from('MZ\x90\x00 non un pdf')))).toEqual([
      400,
      'type_not_recognised',
    ]);
    expect((await upload('teacher', query, Buffer.alloc(70 * 1024, 1))).statusCode).toBe(413);
    const response = await upload('teacher', query, PDF);
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      filename: 'programma.pdf',
      contentType: 'application/pdf',
    });
    ids.attachment = response.json().id;
  });

  it('is read by who may read the act, and by nobody else', async () => {
    const list = (
      await s.parent.client.get(`/attachments?ownerKind=communication&ownerId=${ids.communication}`)
    ).json();
    expect(list).toHaveLength(1);
    const download = await s.parent.client.get(`/attachments/${ids.attachment}/content`);
    expect(download.statusCode).toBe(200);
    expect(download.headers['content-type']).toBe('application/pdf');
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect(download.rawPayload.equals(PDF)).toBe(true);
    expect(error(await stranger.client.get(`/attachments/${ids.attachment}/content`))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    await created(
      s.teacher.client.post(`/attachments/${ids.attachment}/withdraw`, {
        reason: 'programma cambiato',
      }),
    );
    expect(error(await s.parent.client.get(`/attachments/${ids.attachment}/content`))).toEqual([
      404,
      'attachment_not_found',
    ]);
  });

  // TEST-1: who must be refused.
  it('hides the files of a plan from other families and students, and only the uploader withdraws', async () => {
    const student = await addMember(s, 'student', 'Studente Prova');
    const plan = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Prima stesura' } },
      }),
    );
    const planQuery = `ownerKind=student_plan&ownerId=${plan}`;
    expect((await upload('teacher', `${planQuery}&filename=relazione.pdf`, PDF)).statusCode).toBe(
      201,
    );
    expect(error(await stranger.client.get(`/attachments?${planQuery}`))).toEqual([
      403,
      'not_your_student',
    ]);
    expect(error(await student.client.get(`/attachments?${planQuery}`))).toEqual([
      403,
      'not_your_student',
    ]);
    const file = (
      await upload(
        'teacher',
        `ownerKind=communication&ownerId=${ids.communication}&filename=nuovo.pdf`,
        PDF,
      )
    ).json().id;
    expect(
      error(await s.otherTeacher.client.post(`/attachments/${file}/withdraw`, { reason: 'mio' })),
    ).toEqual([403, 'attachment_access_denied']);
    expect(
      error(await s.parent.client.post(`/attachments/${file}/withdraw`, { reason: 'mio' })),
    ).toEqual([403, 'attachment_access_denied']);
  });
});
