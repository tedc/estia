import { studentPlans } from '@registro/db';
import { DOCUMENT_SOURCES, newId } from '@registro/domain';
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
import { READABLE_SOURCES } from './source-reader';

/** An invented work plan: every field from the register, but the one the teacher writes. */
const plan = {
  sections: [
    {
      key: 'intestazione',
      title: 'Intestazione',
      fields: [
        { key: 'scuola', label: 'Scuola', type: 'text', source: 'school.name' },
        { key: 'anno', label: 'Anno', type: 'text', source: 'school.year' },
        { key: 'classe', label: 'Classe', type: 'text', source: 'class.name' },
        { key: 'materia', label: 'Materia', type: 'text', source: 'teaching.subject' },
        { key: 'docente', label: 'Docente', type: 'text', source: 'teaching.teacher' },
        { key: 'studenti', label: 'Studenti', type: 'number', source: 'class.students_count' },
        { key: 'ore', label: 'Ore settimanali', type: 'number', source: 'teaching.weekly_hours' },
        { key: 'svolte', label: 'Ore svolte', type: 'number', source: 'teaching.hours_done' },
        { key: 'pdp', label: 'Con PDP o PEI', type: 'number', source: 'class.plans_count' },
      ],
    },
    {
      key: 'svolto',
      title: 'Programma svolto',
      source: 'teaching.topics',
      fields: [{ key: 'argomenti', label: 'Argomenti', type: 'long_text' }],
    },
    {
      key: 'civica',
      title: 'Educazione civica',
      fields: [
        {
          key: 'lezioni_civica',
          label: 'Lezioni',
          type: 'table',
          source: 'teaching.lessons_civic_education',
          columns: [
            { key: 'date', label: 'Data' },
            { key: 'topic', label: 'Argomento' },
          ],
        },
        { key: 'note', label: 'Note del docente', type: 'long_text' },
      ],
    },
  ],
};

describe.skipIf(!HAS_TEST_DATABASE)('document sources (DOC-2), end to end', () => {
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
    for (const [date, topic, tags] of [
      ['2026-09-21', 'Introduzione al corso', []],
      ['2026-10-19', 'Il Romanico', []],
      ['2026-10-26', 'L’articolo 9 della Costituzione', ['civic_education']],
    ] as const)
      await created(
        s.teacher.client.post('/lessons', {
          classGroupId: s.classId,
          subjectId: s.subjectId,
          date,
          slot: 1,
          topic,
          tags,
        }),
      );
    ids.teaching = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json()[0].id;
    ids.template = await created(
      s.secretary.post('/document-templates', {
        name: 'Piano di lavoro',
        scope: 'teaching',
        definition: plan,
      }),
    );
    ids.trip = await created(
      s.teacher.client.post('/field-trips', {
        schoolYearId: s.yearId,
        kind: 'outing',
        title: 'Visita ai musei',
        destination: 'Firenze',
        startsOn: '2027-03-10',
        endsOn: '2027-03-10',
        classGroupIds: [s.classId],
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('reads every source of the catalog the templates are offered', () => {
    const offered = DOCUMENT_SOURCES.filter((x) => x.inTemplates).map((x) => x.code);
    // `class.projects` waits for the projects of DOC-12: its field stays empty.
    expect(offered.filter((c) => !READABLE_SOURCES.includes(c))).toEqual(['class.projects']);
    for (const code of READABLE_SOURCES)
      expect(DOCUMENT_SOURCES.map((x) => x.code)).toContain(code);
  });

  it('lists the catalog, all of it or for a scope', async () => {
    const all = (await s.teacher.client.get('/document-sources')).json();
    expect(all.length).toBe(DOCUMENT_SOURCES.length);
    const ofClass = (await s.teacher.client.get('/document-sources?scope=class')).json();
    const codes = ofClass.map((x: { code: string }) => x.code);
    expect(codes).toContain('class.students_count');
    expect(codes).not.toContain('teaching.topics');
    expect(codes).not.toContain('class.scrutiny_outcomes');
    expect(ofClass.find((x: { code: string }) => x.code === 'class.council')).toMatchObject({
      type: 'table',
      personal: 'staff_names',
      columns: [
        { key: 'subject', label: 'Materia' },
        { key: 'teacher', label: 'Docente' },
      ],
    });
    expect((await s.parent.client.get('/document-sources')).statusCode).toBe(403);
  });

  it('refuses templates whose sources do not fit: unknown, other scope, wrong field', async () => {
    const withField = (field: Record<string, unknown>, scope = 'class') =>
      s.secretary.post('/document-templates', {
        name: 'Modello',
        scope,
        definition: {
          sections: [{ key: 'a', title: 'A', fields: [{ key: 'f', label: 'F', ...field }] }],
        },
      });
    for (const field of [
      { type: 'text', source: 'class.nome' },
      { type: 'text', source: 'teaching.subject' },
      { type: 'number', source: 'class.name' },
      { type: 'long_text', source: 'class.scrutiny_outcomes' },
    ])
      expect(error(await withField(field))).toEqual([400, 'template_invalid']);
    expect((await withField({ type: 'number', source: 'class.students_count' })).statusCode).toBe(
      201,
    );
  });

  it('prefills the draft from the register for the teacher of the post, empty where data lacks', async () => {
    const response = await s.teacher.client.post('/document-sources/prefill', {
      templateId: ids.template,
      objectId: ids.teaching,
    });
    expect(response.statusCode).toBe(200);
    const draft = response.json();
    expect(draft).toMatchObject({ templateId: ids.template, version: 1, scope: 'teaching' });
    expect(draft.values).toMatchObject({
      scuola: 'Istituto di prova',
      anno: '2026/27',
      classe: '4ª B',
      materia: 'Storia dell’arte',
      docente: 'Prof. Rossi',
      studenti: 1,
      svolte: 3,
      pdp: 0,
      lezioni_civica: [{ date: '26/10/2026', topic: 'L’articolo 9 della Costituzione' }],
    });
    expect(draft.values.argomenti).toBe(
      'Settembre 2026\n- Introduzione al corso\n\nOttobre 2026\n- Il Romanico\n- L’articolo 9 della Costituzione',
    );
    // No timetable yet: the weekly hours stay empty, not zero. The teacher's own field is not in it.
    expect(draft.values.ore).toBeNull();
    expect(draft.empty).toEqual(['ore']);
    expect(draft.values).not.toHaveProperty('note');
    // Never a student's name in the draft of a work plan.
    expect(JSON.stringify(draft)).not.toContain('Verdi');
  });

  it('reads with the permissions of who fills: the colleague and the family are refused', async () => {
    const body = { templateId: ids.template, objectId: ids.teaching };
    expect(error(await s.otherTeacher.client.post('/document-sources/prefill', body))).toEqual([
      403,
      'document_object_denied',
    ]);
    expect((await s.parent.client.post('/document-sources/prefill', body)).statusCode).toBe(403);
    expect((await principal.client.post('/document-sources/prefill', body)).statusCode).toBe(200);
    expect(
      error(
        await s.teacher.client.post('/document-sources/prefill', {
          templateId: ids.template,
          objectId: s.classId,
        }),
      ),
    ).toEqual([400, 'object_required']);
  });

  it('prefills the other scopes: a class, a person, a trip, the school', async () => {
    const template = (scope: string, fields: Record<string, unknown>[]) =>
      created(
        s.secretary.post('/document-templates', {
          name: `Modello ${scope}`,
          scope,
          definition: { sections: [{ key: 'a', title: 'A', fields }] },
        }),
      );
    const cls = await template('class', [
      { key: 'consiglio', label: 'Consiglio', type: 'long_text', source: 'class.council' },
      { key: 'gite', label: 'Uscite', type: 'long_text', source: 'class.trips' },
      { key: 'progetti', label: 'Progetti', type: 'long_text', source: 'class.projects' },
    ]);
    const draft = (
      await s.teacher.client.post('/document-sources/prefill', {
        templateId: cls,
        objectId: s.classId,
      })
    ).json();
    expect(draft.values).toEqual({
      consiglio: '- Storia dell’arte, Prof. Rossi',
      gite: '- 10/03/2027, Visita ai musei, Firenze',
      progetti: '',
    });
    expect(draft.empty).toEqual(['progetti']);
    expect(
      error(
        await s.otherTeacher.client.post('/document-sources/prefill', {
          templateId: cls,
          objectId: s.classId,
        }),
      ),
    ).toEqual([403, 'document_object_denied']);

    const person = await template('person', [
      { key: 'nome', label: 'Nome', type: 'text', source: 'person.name' },
      { key: 'ore', label: 'Ore', type: 'number', source: 'person.appointment_hours' },
    ]);
    expect(
      (
        await s.teacher.client.post('/document-sources/prefill', {
          templateId: person,
          objectId: s.teacher.userId,
        })
      ).json().values,
    ).toEqual({ nome: 'Prof. Rossi', ore: 0 });
    expect(
      error(
        await s.otherTeacher.client.post('/document-sources/prefill', {
          templateId: person,
          objectId: s.teacher.userId,
        }),
      ),
    ).toEqual([403, 'document_object_denied']);

    const trip = await template('trip', [
      { key: 'meta', label: 'Meta', type: 'text', source: 'trip.destination' },
      { key: 'data', label: 'Data', type: 'date', source: 'trip.starts_on' },
      { key: 'classi', label: 'Classi', type: 'long_text', source: 'trip.classes' },
    ]);
    expect(
      (
        await s.teacher.client.post('/document-sources/prefill', {
          templateId: trip,
          objectId: ids.trip,
        })
      ).json().values,
    ).toEqual({ meta: 'Firenze', data: '2027-03-10', classi: '- 4ª B' });

    const school = await template('school', [
      { key: 'scuola', label: 'Scuola', type: 'text', source: 'school.name' },
    ]);
    expect(
      (await s.otherTeacher.client.post('/document-sources/prefill', { templateId: school })).json()
        .values,
    ).toEqual({ scuola: 'Istituto di prova' });
  });

  it('counts only the plans of special needs, and a person is only of the personnel', async () => {
    const body = { templateId: ids.template, objectId: ids.teaching };
    const count = async () =>
      (await s.teacher.client.post('/document-sources/prefill', body)).json().values.pdp;
    // A PFI (every student of a vocational course has one) is not a special need.
    await h.owner.db.insert(studentPlans).values({
      id: newId('studentPlan'),
      schoolId: s.schoolId,
      studentId: s.studentId,
      schoolYearId: s.yearId,
      kind: 'pfi',
      version: 1,
      sections: {},
      authorId: s.teacher.userId,
    });
    expect(await count()).toBe(0);
    await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pdp',
        schoolYearId: s.yearId,
        sections: { misure_dispensative: { text: 'Misure inventate' } },
      }),
    );
    expect(await count()).toBe(1);

    const person = await created(
      s.secretary.post('/document-templates', {
        name: 'Modello della persona',
        scope: 'person',
        definition: {
          sections: [
            {
              key: 'a',
              title: 'A',
              fields: [{ key: 'nome', label: 'Nome', type: 'text', source: 'person.name' }],
            },
          ],
        },
      }),
    );
    // The guardian is a member of the school, not of its personnel: no name of the family.
    expect(
      error(
        await principal.client.post('/document-sources/prefill', {
          templateId: person,
          objectId: s.parent.userId,
        }),
      ),
    ).toEqual([404, 'document_object_not_found']);
  });

  it('another school sees neither the template nor the objects', async () => {
    expect(
      error(
        await other.teacher.client.post('/document-sources/prefill', {
          templateId: ids.template,
          objectId: ids.teaching,
        }),
      ),
    ).toEqual([404, 'document_template_not_found']);
    const theirs = await created(
      other.secretary.post('/document-templates', {
        name: 'Piano di lavoro',
        scope: 'teaching',
        definition: plan,
      }),
    );
    expect(
      error(
        await other.secretary.post('/document-sources/prefill', {
          templateId: theirs,
          objectId: ids.teaching,
        }),
      ),
    ).toEqual([404, 'document_object_not_found']);
  });
});
