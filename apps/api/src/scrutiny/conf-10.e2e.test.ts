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

/** CONF-10: the school's model of the minutes of a scrutinio and the words of the outcomes. */
describe.skipIf(!HAS_TEST_DATABASE)('model of the scrutiny minutes, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let coordinator: { userId: string; client: Client };
  let scrutinyId: string;
  const path = '/school/scrutiny-minutes-settings';
  const latestDraft = async (): Promise<string> => {
    const versions = (await s.teacher.client.get(`/scrutinies/${scrutinyId}/minutes`)).json();
    return [...versions].sort((a, b) => b.version - a.version)[0].body;
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h, { level: 3 });
    principal = await addMember(s, 'principal', 'Dirigente');
    coordinator = await addMember(s, 'teacher', 'Prof. Gialli');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: coordinator.userId }),
    );
    const periodId = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'other',
        ordinal: 1,
        name: 'Anno',
        startsOn: '2026-09-14',
        endsOn: '2027-06-10',
      }),
    );
    scrutinyId = await created(
      coordinator.client.post('/scrutinies', { periodId, classGroupId: s.classId }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('reads the register’s suggestion until the school chooses', async () => {
    const view = (await s.teacher.client.get(path)).json();
    expect(view.template).toContain('{students}');
    expect(view.labels).toMatchObject({ admitted: 'ammesso/a', undecided: 'da deliberare' });
    expect(view.defaults).toEqual({ template: view.template, labels: view.labels });
    await created(coordinator.client.post(`/scrutinies/${scrutinyId}/minutes`, {}));
    const draft = await latestDraft();
    expect(draft).toContain('Scrutinio Anno, classe 3ª B, anno scolastico 2026/27.');
    expect(draft).toMatch(/: da deliberare$/m);
  });

  it('is changed by the presidenza only, with a valid template', async () => {
    const view = (await s.teacher.client.get(path)).json();
    const chosen = {
      template: 'Verbale del consiglio della classe {className}, a.s. {schoolYear}\n\n{students}',
      labels: { ...view.labels, undecided: 'in attesa di delibera' },
    };
    expect(error(await s.teacher.client.post(path, chosen))).toEqual([403, 'role_required']);
    expect(error(await s.secretary.post(path, chosen))).toEqual([403, 'role_required']);
    expect(
      error(
        await principal.client.post(path, { ...chosen, template: 'Classe {classe} {students}' }),
      ),
    ).toEqual([400, 'unknown_placeholder']);
    expect(
      error(await principal.client.post(path, { ...chosen, template: 'Classe {className}' })),
    ).toEqual([400, 'students_required']);
    await created(principal.client.post(path, chosen));
    expect((await s.teacher.client.get(path)).json()).toMatchObject(chosen);
  });

  it('drafts the minutes in the school’s model', async () => {
    await created(coordinator.client.post(`/scrutinies/${scrutinyId}/minutes`, {}));
    const draft = await latestDraft();
    expect(draft.startsWith('Verbale del consiglio della classe 3ª B, a.s. 2026/27\n\n- ')).toBe(
      true,
    );
    expect(draft).toMatch(/: in attesa di delibera$/m);
    expect(draft).not.toContain('Esiti:');
  });
});
