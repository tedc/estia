import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';
import { addDays } from '../common/dates';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
/** The file of «Scarica» of the composer (`tools/verifiche`). */
const PAPER = Buffer.from(
  JSON.stringify({ formato: 'verifiche/prova', versione: 1, dati: { titolo: 'Frazioni' } }),
);

/**
 * The paper of a planned assessment (PRV-1): attached by its teacher (the composer's `.json`, the
 * PDF, the Word copy; even two files), seen only by the teacher and the presidenza until the
 * teacher releases it to the class after the date the school allows.
 */
describe.skipIf(!HAS_TEST_DATABASE)('the paper of an assessment (PRV-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  const ids = { future: '', past: '', json: '' };
  const today = todayInItaly();
  const plan = (date: string) =>
    created(
      s.teacher.client.post('/assessments', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date,
        kind: 'written',
        description: 'Frazioni',
      }),
    );
  const attach = (client: SchoolFixture['secretary'], owner: string, name: string, body: Buffer) =>
    client.postBytes(
      `/attachments?ownerKind=assessment&ownerId=${owner}&filename=${encodeURIComponent(name)}`,
      body,
    );
  const list = (client: SchoolFixture['secretary'], owner: string) =>
    client.get(`/attachments?ownerKind=assessment&ownerId=${owner}`);
  const agendaOf = async (date: string) =>
    (await s.teacher.client.get(`/classes/${s.classId}/agenda?from=${date}&to=${date}`))
      .json()
      .assessments.find((a: { id: string }) => a.id === ids.past || a.id === ids.future);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    // A colleague of the class: he does not see the paper unless the school chooses so.
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    ids.future = await plan(addDays(today, 3));
    ids.past = await plan(addDays(today, -2));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('takes the composer file and its print, two files on one test', async () => {
    const json = await attach(s.teacher.client, ids.future, 'frazioni.json', PAPER);
    expect(json.statusCode).toBe(201);
    expect(json.json()).toMatchObject({ contentType: 'application/json', ownerKind: 'assessment' });
    ids.json = json.json().id;
    expect((await attach(s.teacher.client, ids.future, 'semplificata.pdf', PDF)).statusCode).toBe(
      201,
    );
    expect((await list(s.teacher.client, ids.future)).json()).toHaveLength(2);
    // A .json is a paper of a test, not a file for any act.
    const communication = await created(
      s.teacher.client.post('/communications', {
        title: 'Uscita',
        body: 'Programma',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      }),
    );
    expect(
      error(
        await s.teacher.client.postBytes(
          `/attachments?ownerKind=communication&ownerId=${communication}&filename=a.json`,
          PAPER,
        ),
      ),
    ).toEqual([400, 'type_not_allowed']);
  });

  it('is seen only by its teacher and the presidenza before the release', async () => {
    expect((await list(principal.client, ids.future)).json()).toHaveLength(2);
    expect((await principal.client.get(`/attachments/${ids.json}/content`)).statusCode).toBe(200);
    for (const client of [s.parent.client, s.otherTeacher.client, s.secretary]) {
      expect(error(await list(client, ids.future))).toEqual([403, 'attachment_access_denied']);
      expect(error(await client.get(`/attachments/${ids.json}/content`))).toEqual([
        403,
        'attachment_access_denied',
      ]);
    }
    expect(error(await attach(s.otherTeacher.client, ids.future, 'b.pdf', PDF))).toEqual([
      403,
      'attachment_access_denied',
    ]);
  });

  it('is not released before the day the school allows', async () => {
    const future = await agendaOf(addDays(today, 3));
    expect(future).toMatchObject({
      papersReleasedAt: null,
      papersReleasableFrom: addDays(today, 4),
    });
    expect(
      error(await s.teacher.client.post(`/assessments/${ids.future}/release-papers`, {})),
    ).toEqual([422, 'papers_too_early']);
  });

  it('is released by its teacher after the date, once, and then the class reads it', async () => {
    const paper = await attach(s.teacher.client, ids.past, 'frazioni.pdf', PDF);
    expect(paper.statusCode).toBe(201);
    expect(error(await list(s.parent.client, ids.past))).toEqual([403, 'attachment_access_denied']);
    expect(
      error(await s.otherTeacher.client.post(`/assessments/${ids.past}/release-papers`, {})),
    ).toEqual([403, 'not_your_assessment']);
    await created(s.teacher.client.post(`/assessments/${ids.past}/release-papers`, {}));
    expect(
      error(await s.teacher.client.post(`/assessments/${ids.past}/release-papers`, {})),
    ).toEqual([422, 'papers_already_released']);
    expect((await agendaOf(addDays(today, -2))).papersReleasedAt).not.toBeNull();
    const files = (await list(s.parent.client, ids.past)).json();
    expect(files).toHaveLength(1);
    expect((await s.parent.client.get(`/attachments/${files[0].id}/content`)).statusCode).toBe(200);
    // Reading is not writing: the family never attaches nor withdraws.
    expect(error(await attach(s.parent.client, ids.past, 'c.pdf', PDF))).toEqual([
      403,
      'attachment_access_denied',
    ]);
  });

  it('follows the school: the colleagues may read it before, or it is never released', async () => {
    expect(error(await s.teacher.client.post('/school/assessment-paper-settings', {}))).toEqual([
      400,
      'validation_failed',
    ]);
    expect(
      error(
        await s.teacher.client.post('/school/assessment-paper-settings', {
          release: 'never',
          classTeachersRead: true,
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post('/school/assessment-paper-settings', {
        release: 'never',
        classTeachersRead: true,
      }),
    );
    expect((await s.teacher.client.get('/school/assessment-paper-settings')).json()).toEqual({
      release: 'never',
      classTeachersRead: true,
    });
    expect((await list(s.otherTeacher.client, ids.future)).json()).toHaveLength(2);
    expect(error(await list(s.parent.client, ids.future))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    const another = await plan(addDays(today, -3));
    expect(
      error(await s.teacher.client.post(`/assessments/${another}/release-papers`, {})),
    ).toEqual([422, 'papers_release_disabled']);
    expect((await agendaOf(addDays(today, 3))).papersReleasableFrom).toBeNull();
  });

  it('takes no more files once the assessment is cancelled', async () => {
    await created(
      s.teacher.client.post(`/assessments/${ids.future}/cancel`, { reason: 'gita della classe' }),
    );
    expect(error(await attach(s.teacher.client, ids.future, 'd.pdf', PDF))).toEqual([
      422,
      'assessment_cancelled',
    ]);
  });
});
