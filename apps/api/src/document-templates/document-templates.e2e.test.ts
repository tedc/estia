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

/** An invented work plan for the fifth classes of one course. */
const definition = {
  sections: [
    {
      key: 'class_profile',
      title: 'Situazione iniziale della classe',
      fields: [
        {
          key: 'students',
          label: 'Numero di studenti',
          type: 'number',
          required: true,
          source: 'class.students_count',
        },
        { key: 'profile', label: 'Profilo della classe', type: 'long_text', required: true },
      ],
    },
    {
      key: 'planning',
      title: 'Programmazione',
      fields: [
        {
          key: 'method',
          label: 'Metodologie',
          type: 'multi_choice',
          options: ['Lezione frontale', 'Laboratorio'],
        },
        { key: 'teacher_signature', label: 'Firma del docente', type: 'signature', required: true },
      ],
    },
  ],
};

describe.skipIf(!HAS_TEST_DATABASE)('document templates (DOC-1), end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { client: Client };
  let courseId: string;
  let templateId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    courseId = await created(s.secretary.post('/courses', { name: 'Liceo scientifico' }));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is created by the office with its first version and the initial choices', async () => {
    templateId = await created(
      s.secretary.post('/document-templates', {
        name: 'Piano di lavoro annuale',
        scope: 'teaching',
        schoolOrders: ['secondaria_secondo_grado'],
        courseIds: [courseId],
        classLevels: [5],
        definition,
        settings: { deadline: { kind: 'yearly', month: 10, day: 31 } },
      }),
    );
    const template = (await s.teacher.client.get(`/document-templates/${templateId}`)).json();
    expect(template).toMatchObject({
      name: 'Piano di lavoro annuale',
      scope: 'teaching',
      status: 'active',
      latestVersion: 1,
      courseIds: [courseId],
      classLevels: [5],
      retirement: null,
    });
    expect(template.versions).toHaveLength(1);
    expect(template.versions[0].settings).toEqual({
      filledBy: ['teaching_teacher'],
      recipients: [{ kind: 'office', office: 'students_office' }],
      signatures: ['author'],
      channel: 'register',
      protocol: false,
      albo: false,
      visibility: 'author_and_recipients',
      deadline: { kind: 'yearly', month: 10, day: 31 },
    });
    expect(template.versions[0].definition.sections.map((x: { key: string }) => x.key)).toEqual([
      'class_profile',
      'planning',
    ]);
  });

  it('refuses a broken definition or choices with stable codes', async () => {
    const post = (body: Record<string, unknown>) =>
      s.secretary.post('/document-templates', {
        name: 'Modello rotto',
        scope: 'class',
        definition,
        ...body,
      });
    expect(error(await post({ definition: { sections: [] } }))).toEqual([400, 'template_invalid']);
    expect(error(await post({ settings: { filledBy: ['teaching_teacher'] } }))).toEqual([
      400,
      'template_invalid',
    ]);
    expect(error(await post({ settings: { albo: true } }))).toEqual([400, 'template_invalid']);
    expect(error(await post({ courseIds: [`crs_${'0'.repeat(20)}`] }))).toEqual([
      400,
      'course_not_found',
    ]);
    expect(error(await post({ scope: 'universe' }))).toEqual([400, 'validation_failed']);
    expect(
      error(
        await s.secretary.post('/document-templates', {
          name: 'piano di lavoro annuale ',
          scope: 'teaching',
          definition,
        }),
      ),
    ).toEqual([409, 'already_exists']);
  });

  it('adds versions without touching the old ones', async () => {
    const changed = {
      sections: [
        ...definition.sections,
        {
          key: 'assessment',
          title: 'Verifiche',
          fields: [{ key: 'tests', label: 'Numero di verifiche', type: 'number', required: true }],
        },
      ],
    };
    await created(
      s.secretary.post(`/document-templates/${templateId}/versions`, {
        definition: changed,
        settings: { protocol: true, albo: true, visibility: 'class_council' },
      }),
    );
    const template = (await s.teacher.client.get(`/document-templates/${templateId}`)).json();
    expect(template.latestVersion).toBe(2);
    expect(template.versions.map((v: { version: number }) => v.version)).toEqual([1, 2]);
    expect(template.versions[0].definition.sections).toHaveLength(2);
    expect(template.versions[0].settings.protocol).toBe(false);
    expect(template.versions[1].definition.sections).toHaveLength(3);
    expect(template.versions[1].settings).toMatchObject({ protocol: true, albo: true });
  });

  // TEST-1: who must be refused.
  it('is managed only by the administration and read only by the staff of the school', async () => {
    const attempt = {
      name: 'Modello del docente',
      scope: 'teaching',
      definition,
    };
    expect(error(await s.teacher.client.post('/document-templates', attempt))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await s.teacher.client.post(`/document-templates/${templateId}/versions`, { definition }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await s.teacher.client.post(`/document-templates/${templateId}/retire`, {
          reason: 'Non mi serve',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get('/document-templates'))).toEqual([403, 'role_required']);
    expect((await other.secretary.get('/document-templates')).json()).toEqual([]);
    expect(error(await other.secretary.get(`/document-templates/${templateId}`))).toEqual([
      404,
      'document_template_not_found',
    ]);
  });

  it('is retired with a reason by the presidenza, stays readable and takes no new version', async () => {
    await created(
      principal.client.post(`/document-templates/${templateId}/retire`, {
        reason: 'Sostituito dal modello deliberato dal collegio',
      }),
    );
    const template = (await s.teacher.client.get(`/document-templates/${templateId}`)).json();
    expect(template.status).toBe('retired');
    expect(template.retirement.reason).toBe('Sostituito dal modello deliberato dal collegio');
    expect(template.versions).toHaveLength(2);
    expect(
      error(await s.secretary.post(`/document-templates/${templateId}/versions`, { definition })),
    ).toEqual([422, 'template_retired']);
    expect(
      error(
        await s.secretary.post(`/document-templates/${templateId}/retire`, { reason: 'Di nuovo' }),
      ),
    ).toEqual([422, 'template_retired']);
    expect((await s.teacher.client.get('/document-templates?status=active')).json()).toEqual([]);
    const retired = (await s.teacher.client.get('/document-templates?status=retired')).json();
    expect(retired.map((t: { id: string }) => t.id)).toEqual([templateId]);
    // A retired template frees its name for the one that replaces it.
    await created(
      s.secretary.post('/document-templates', {
        name: 'Piano di lavoro annuale',
        scope: 'teaching',
        definition,
      }),
    );
  });
});
