import { auditLog } from '@registro/db';
import { eq } from 'drizzle-orm';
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

/** A relazione of a teaching post: prefilled subject and class, a required text, a choice. */
const report = {
  sections: [
    {
      key: 'quadro',
      title: 'Quadro',
      fields: [
        { key: 'materia', label: 'Materia', type: 'text', source: 'teaching.subject' },
        { key: 'classe', label: 'Classe', type: 'text', source: 'class.name' },
        { key: 'profilo', label: 'Profilo della classe', type: 'long_text', required: true },
        { key: 'livello', label: 'Livello', type: 'choice', options: ['Alto', 'Medio', 'Basso'] },
        { key: 'scansione', label: 'Scansione', type: 'attachment' },
      ],
    },
  ],
};

/** Documents filled from a template of the school (DOC-3), on the object of its scope. */
describe.skipIf(!HAS_TEST_DATABASE)('documents filled from a template, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    ids.teaching = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json()[0].id;
    ids.report = await created(
      s.secretary.post('/document-templates', {
        name: 'Relazione finale disciplinare',
        scope: 'teaching',
        definition: report,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('opens the document from the template, prefilled, for who fills it only', async () => {
    const body = { kind: 'custom', templateId: ids.report, objectId: ids.teaching };
    expect(error(await s.otherTeacher.client.post('/documents', body))).toEqual([
      403,
      'document_access_denied',
    ]);
    expect(
      error(await s.teacher.client.post('/documents', { kind: 'custom', templateId: ids.report })),
    ).toEqual([400, 'object_required']);
    expect(
      error(
        await s.teacher.client.post('/documents', { ...body, values: { livello: 'Altissimo' } }),
      ),
    ).toEqual([400, 'document_values_invalid']);
    ids.doc = await created(
      s.teacher.client.post('/documents', { ...body, values: { livello: 'Medio' } }),
    );
    const doc = (await s.teacher.client.get(`/documents/${ids.doc}`)).json();
    expect(doc).toMatchObject({
      kind: 'custom',
      status: 'draft',
      templateId: ids.report,
      templateVersion: 1,
      scope: 'teaching',
      objectId: ids.teaching,
      teachingId: ids.teaching,
      classGroupId: s.classId,
      cancellation: null,
    });
    expect(doc.versions[0].values).toEqual({
      materia: expect.any(String),
      classe: '4ª B',
      livello: 'Medio',
    });
    expect(doc.versions[0].body).toContain('Classe: 4ª B');
    // One per template, object and year.
    expect(error(await s.teacher.client.post('/documents', body))).toEqual([409, 'already_exists']);
  });

  it('changes a prefilled field by hand in a new version, never overwriting', async () => {
    expect(
      error(await s.teacher.client.post(`/documents/${ids.doc}/versions`, { body: 'Solo testo' })),
    ).toEqual([400, 'values_required']);
    expect(
      error(
        await s.teacher.client.post(`/documents/${ids.doc}/versions`, {
          values: { inesistente: 'x' },
        }),
      ),
    ).toEqual([400, 'document_values_invalid']);
    expect(error(await s.teacher.client.post(`/documents/${ids.doc}/submit`, {}))).toEqual([
      422,
      'document_incomplete',
    ]);
    await created(
      s.teacher.client.post(`/documents/${ids.doc}/versions`, {
        values: { materia: 'Storia dell’arte (indirizzo)', classe: '4ª B', profilo: 'Attenta.' },
      }),
    );
    const doc = (await s.teacher.client.get(`/documents/${ids.doc}`)).json();
    expect(doc.versions.map((v: { version: number }) => v.version)).toEqual([1, 2]);
    expect(doc.versions[0].values.livello).toBe('Medio');
    expect(doc.versions[1].values).toEqual({
      materia: 'Storia dell’arte (indirizzo)',
      classe: '4ª B',
      profilo: 'Attenta.',
    });
  });

  it('inherits the permissions of the document on its attachments', async () => {
    const attach = (client: Client) =>
      client.postBytes(
        `/attachments?ownerKind=school_document&ownerId=${ids.doc}&filename=scansione.pdf`,
        PDF,
      );
    expect(error(await attach(s.otherTeacher.client))).toEqual([403, 'document_access_denied']);
    ids.file = await created(attach(s.teacher.client));
    const values = { profilo: 'Attenta.', scansione: ids.file };
    await created(s.teacher.client.post(`/documents/${ids.doc}/versions`, { values }));
    // Only a file of this document: not one invented, not one of another document.
    expect(
      error(
        await s.teacher.client.post(`/documents/${ids.doc}/versions`, {
          values: { ...values, scansione: 'att_01INESISTENTE' },
        }),
      ),
    ).toEqual([400, 'attachment_not_found']);
  });

  it('is read by the author, the recipients and the presidenza, not by a colleague or a family', async () => {
    expect((await s.secretary.get(`/documents/${ids.doc}`)).statusCode).toBe(200);
    expect((await principal.client.get(`/documents/${ids.doc}`)).statusCode).toBe(200);
    expect(error(await s.otherTeacher.client.get(`/documents/${ids.doc}`))).toEqual([
      403,
      'document_access_denied',
    ]);
    expect(error(await s.parent.client.get(`/documents/${ids.doc}`))).toEqual([
      403,
      'document_access_denied',
    ]);
    const list = (await s.teacher.client.get(`/documents?templateId=${ids.report}`)).json();
    expect(list.map((d: { id: string }) => d.id)).toEqual([ids.doc]);
    expect((await s.otherTeacher.client.get('/documents')).json()).toEqual([]);
  });

  it('is approved by the presidenza and then final: no cancellation, no version', async () => {
    await created(s.teacher.client.post(`/documents/${ids.doc}/submit`, {}));
    expect(error(await s.teacher.client.post(`/documents/${ids.doc}/approve`, {}))).toEqual([
      403,
      'document_access_denied',
    ]);
    await created(principal.client.post(`/documents/${ids.doc}/approve`, {}));
    expect(
      error(
        await principal.client.post(`/documents/${ids.doc}/cancel`, { reason: 'Ripensamento' }),
      ),
    ).toEqual([422, 'document_approved']);
    expect(
      error(
        await s.teacher.client.post(`/documents/${ids.doc}/versions`, { values: { profilo: 'x' } }),
      ),
    ).toEqual([422, 'document_approved']);
  });

  it('cancels a document handed in by mistake with a reason: it stays, marked cancelled', async () => {
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: s.teacher.userId }),
    );
    const classTemplate = await created(
      s.secretary.post('/document-templates', {
        name: 'Relazione del coordinatore',
        scope: 'class',
        definition: {
          sections: [
            {
              key: 'a',
              title: 'Relazione',
              fields: [
                {
                  key: 'studenti',
                  label: 'Studenti',
                  type: 'number',
                  source: 'class.students_count',
                },
                { key: 'sintesi', label: 'Sintesi', type: 'long_text' },
              ],
            },
          ],
        },
        settings: { filledBy: ['class_coordinator'], visibility: 'class_council' },
      }),
    );
    const body = { kind: 'custom', templateId: classTemplate, objectId: s.classId };
    expect(error(await s.otherTeacher.client.post('/documents', body))).toEqual([
      403,
      'document_access_denied',
    ]);
    const doc = await created(s.teacher.client.post('/documents', body));
    expect((await s.teacher.client.get(`/documents/${doc}`)).json().versions[0].values).toEqual({
      studenti: 1,
    });
    await created(s.teacher.client.post(`/documents/${doc}/submit`, {}));
    expect(
      error(await s.otherTeacher.client.post(`/documents/${doc}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, 'document_access_denied']);
    await created(
      s.teacher.client.post(`/documents/${doc}/cancel`, { reason: 'Consegnato per errore' }),
    );
    const cancelled = (await principal.client.get(`/documents/${doc}`)).json();
    expect(cancelled.status).toBe('submitted');
    expect(cancelled.cancellation).toMatchObject({
      cancelledBy: s.teacher.userId,
      reason: 'Consegnato per errore',
    });
    expect(
      error(await s.teacher.client.post(`/documents/${doc}/cancel`, { reason: 'Di nuovo' })),
    ).toEqual([422, 'document_cancelled']);
    expect(error(await principal.client.post(`/documents/${doc}/approve`, {}))).toEqual([
      422,
      'document_cancelled',
    ]);
    expect(
      error(
        await s.teacher.client.postBytes(
          `/attachments?ownerKind=school_document&ownerId=${doc}&filename=a.pdf`,
          PDF,
        ),
      ),
    ).toEqual([422, 'document_cancelled']);
    // Cancelled, a new one may be opened on the same class.
    ids.classDoc = await created(s.teacher.client.post('/documents', body));
    // The template opens it to the class council: still not to the families.
    const colleague = await addMember(s, 'teacher', 'Prof.ssa Verdi');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: colleague.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    expect((await colleague.client.get(`/documents/${ids.classDoc}`)).statusCode).toBe(200);
    expect(error(await s.parent.client.get(`/documents/${ids.classDoc}`))).toEqual([
      403,
      'document_access_denied',
    ]);
    const audit = await h.owner.db.select().from(auditLog).where(eq(auditLog.targetId, doc));
    expect(audit.map((r) => r.action)).toEqual(
      expect.arrayContaining(['document.create', 'document.submit', 'document.cancel']),
    );
    expect(audit.find((r) => r.action === 'document.cancel')?.details).toMatchObject({
      reason: 'Consegnato per errore',
    });
  });

  it('fills the other scopes: the school by the office, a person by themselves', async () => {
    const template = (scope: string, settings: Record<string, unknown> = {}) =>
      created(
        s.secretary.post('/document-templates', {
          name: `Modulo ${scope}`,
          scope,
          definition: {
            sections: [
              {
                key: 'a',
                title: 'A',
                fields: [{ key: 'scuola', label: 'Scuola', type: 'text', source: 'school.name' }],
              },
            ],
          },
          settings,
        }),
      );
    const school = await template('school');
    expect(
      error(await s.teacher.client.post('/documents', { kind: 'custom', templateId: school })),
    ).toEqual([403, 'document_access_denied']);
    expect(
      error(
        await s.secretary.post('/documents', {
          kind: 'custom',
          templateId: school,
          objectId: s.classId,
        }),
      ),
    ).toEqual([400, 'object_not_expected']);
    const schoolDoc = await created(
      s.secretary.post('/documents', { kind: 'custom', templateId: school }),
    );
    const read = (await s.secretary.get(`/documents/${schoolDoc}`)).json();
    expect(read).toMatchObject({ scope: 'school', objectId: null, classGroupId: null });
    expect(read.versions[0].values.scuola).toBeTruthy();

    const person = await template('person');
    const mine = { kind: 'custom', templateId: person, objectId: s.teacher.userId };
    expect(error(await s.otherTeacher.client.post('/documents', mine))).toEqual([
      403,
      'document_access_denied',
    ]);
    expect(
      error(await s.teacher.client.post('/documents', { ...mine, objectId: s.parent.userId })),
    ).toEqual([404, 'document_object_not_found']);
    const own = await created(s.teacher.client.post('/documents', mine));
    expect((await s.teacher.client.get(`/documents/${own}`)).json()).toMatchObject({
      scope: 'person',
      objectId: s.teacher.userId,
    });

    const project = await template('project', { filledBy: ['presidenza'] });
    expect(
      error(
        await principal.client.post('/documents', {
          kind: 'custom',
          templateId: project,
          objectId: 'prj_01X',
        }),
      ),
    ).toEqual([422, 'scope_not_available']);
  });

  it('refuses a retired template and one that does not apply to the class', async () => {
    const fifths = await created(
      s.secretary.post('/document-templates', {
        name: 'Solo quinte',
        scope: 'teaching',
        classLevels: [5],
        definition: report,
      }),
    );
    expect(
      error(
        await s.teacher.client.post('/documents', {
          kind: 'custom',
          templateId: fifths,
          objectId: ids.teaching,
        }),
      ),
    ).toEqual([422, 'template_not_applicable']);
    await created(
      s.secretary.post(`/document-templates/${fifths}/retire`, { reason: 'Non serve' }),
    );
    expect(
      error(
        await s.teacher.client.post('/documents', {
          kind: 'custom',
          templateId: fifths,
          objectId: ids.teaching,
        }),
      ),
    ).toEqual([422, 'template_retired']);
  });

  it('keeps the four kinds of before as they were, now cancellable too', async () => {
    const plan = await created(
      s.teacher.client.post('/documents', { kind: 'work_plan', teachingId: ids.teaching }),
    );
    const read = (await s.teacher.client.get(`/documents/${plan}`)).json();
    expect(read).toMatchObject({
      kind: 'work_plan',
      templateId: null,
      templateVersion: null,
      scope: null,
      objectId: null,
      cancellation: null,
    });
    expect(read.versions[0].values).toBeNull();
    expect(
      error(await s.teacher.client.post(`/documents/${plan}/versions`, { values: {} })),
    ).toEqual([400, 'body_required']);
    await created(
      s.teacher.client.post(`/documents/${plan}/cancel`, { reason: 'Cattedra sbagliata' }),
    );
    // Cancelled, the post takes a new work plan.
    await created(
      s.teacher.client.post('/documents', { kind: 'work_plan', teachingId: ids.teaching }),
    );
    const list = (await s.teacher.client.get(`/classes/${s.classId}/documents`)).json();
    expect(list.filter((d: { kind: string }) => d.kind === 'work_plan')).toHaveLength(2);
  });

  it('another school sees neither the documents nor the templates', async () => {
    expect(error(await other.teacher.client.get(`/documents/${ids.doc}`))).toEqual([
      404,
      'document_not_found',
    ]);
    expect(
      error(
        await other.secretary.post('/documents', {
          kind: 'custom',
          templateId: ids.report,
          objectId: ids.teaching,
        }),
      ),
    ).toEqual([404, 'document_template_not_found']);
  });
});
