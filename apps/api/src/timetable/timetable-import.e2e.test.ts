import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** A timetable from a timetabling program: preview first, then all or nothing. */
describe.skipIf(!HAS_TEST_DATABASE)('timetable import', () => {
  let h: Harness;
  let s: SchoolFixture;
  let rossi: string;
  let bianchi: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    const members = (await s.secretary.get('/members')).json();
    const email = (userId: string) =>
      members.find((m: { userId: string }) => m.userId === userId).email;
    rossi = email(s.teacher.userId);
    bianchi = email(s.otherTeacher.userId);
  });

  afterAll(async () => {
    await h?.close();
  });

  const good = () => [
    'classe;giorno;ora;materia;docente',
    `4ª B;lun;1;Storia dell’arte;${rossi}`,
    `4B;lunedì;2;Matematica;${bianchi.toUpperCase()}`,
  ];
  const entries = async () =>
    (await s.secretary.get(`/classes/${s.classId}/timetable?on=2026-10-19`)).json().entries;

  it('lists the wrong rows and applies nothing while there is one', async () => {
    const csv = [...good(), `5A;mar;1;Matematica;${bianchi}`, `4B;1;1;Matematica;${bianchi}`].join(
      '\n',
    );
    const body = { csv, validFrom: '2026-10-19' };
    const preview = (await s.secretary.post('/timetable-imports/preview', body)).json();
    expect(preview).toMatchObject({ missingColumns: [], rows: 4, valid: 2 });
    expect(preview.errors.map((e: { line: number }) => e.line)).toEqual([4, 5]);
    expect(preview.errors[0].messages.join(' ')).toMatch(/cattedra/);
    expect(preview.errors[1].messages.join(' ')).toMatch(/classe ha già/);
    expect(error(await s.secretary.post('/timetable-imports', body))).toEqual([
      422,
      'import_has_errors',
    ]);
    expect(await entries()).toEqual([]);
  });

  it('applies a clean file at once, for the office only', async () => {
    const body = { csv: good().join('\n'), validFrom: '2026-10-19' };
    expect(error(await s.teacher.client.post('/timetable-imports', body))).toEqual([
      403,
      expect.any(String),
    ]);
    expect((await s.secretary.post('/timetable-imports', body)).json()).toEqual({ created: 2 });
    expect(
      (await entries()).map((e: { slot: number; subjectName: string }) => [e.slot, e.subjectName]),
    ).toEqual([
      [1, 'Storia dell’arte'],
      [2, 'Matematica'],
    ]);
    // Applied twice, the same hours are refused: nothing is doubled.
    const again = (await s.secretary.post('/timetable-imports/preview', body)).json();
    expect(again.valid).toBe(0);
  });
});
