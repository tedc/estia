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

// SEC-7 (audit of 20/11, M6): running the records (`register.admin`) reads every class but writes
// no teacher's act and no council's act. The secretariat, the DSGA and the students office get a
// 403 on grades, notes, assessments, the scrutinio and derogations, and annul the acts of others
// only if the school allows it (`annulOthersRoles` of /school/register-settings, none at first);
// the presidenza (`register.override`) passes; reading stays.
const DAY = '2026-10-19';

describe.skipIf(!HAS_TEST_DATABASE)('the secretariat does not write teachers’ acts (SEC-7)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: Client;
  let offices: [string, Client][];
  const grade = (client: Client) =>
    client.post('/grades', {
      studentId: s.studentId,
      subjectId: s.subjectId,
      date: DAY,
      kind: 'written',
      written: '7',
    });
  const note = (client: Client) =>
    client.post('/notes', {
      classGroupId: s.classId,
      kind: 'disciplinary',
      date: DAY,
      text: 'Disturba la lezione',
      studentIds: [s.studentId],
    });
  const assessment = (client: Client) =>
    client.post('/assessments', {
      classGroupId: s.classId,
      subjectId: s.subjectId,
      date: '2026-10-22',
      kind: 'written',
      description: 'Il Gotico',
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    dsga = (await addMember(s, 'dsga', 'DSGA')).client;
    const students = await addMember(s, 'admin_assistant_students', 'Ufficio alunni');
    offices = [
      ['secretary', s.secretary],
      ['dsga', dsga],
      ['admin_assistant_students', students.client],
    ];
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses grades, notes and assessments from the offices; the presidenza passes', async () => {
    for (const [role, client] of offices) {
      expect([role, ...error(await grade(client))]).toEqual([role, 403, 'not_your_class']);
      expect([role, ...error(await note(client))]).toEqual([role, 403, 'not_your_class']);
      expect([role, ...error(await assessment(client))]).toEqual([role, 403, 'not_your_class']);
    }
    await created(grade(principal.client));
    await created(note(principal.client));
    // Reading stays with who runs the records.
    const read = await s.secretary.get(`/classes/${s.classId}/grades`);
    expect(read.statusCode).toBe(200);
    expect(read.json()).toHaveLength(1);
    expect((await s.secretary.get(`/classes/${s.classId}/notes`)).statusCode).toBe(200);
  });

  it('annuls the acts of others only as the school allows', async () => {
    const gradeId = await created(grade(s.teacher.client));
    const noteId = await created(note(s.teacher.client));
    const absenceId = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: DAY,
        kind: 'absence',
      }),
    );
    const assessmentId = await created(assessment(s.teacher.client));
    const cancel = (client: Client, path: string) => client.post(path, { reason: 'Errore' });
    for (const [role, client] of offices) {
      expect([role, ...error(await cancel(client, `/grades/${gradeId}/cancel`))]).toEqual([
        role,
        403,
        'not_your_grade',
      ]);
      expect([role, ...error(await cancel(client, `/notes/${noteId}/cancel`))]).toEqual([
        role,
        403,
        'not_your_note',
      ]);
      expect([
        role,
        ...error(await cancel(client, `/attendance-events/${absenceId}/cancel`)),
      ]).toEqual([role, 403, 'not_your_record']);
      expect([role, ...error(await cancel(client, `/assessments/${assessmentId}/cancel`))]).toEqual(
        [role, 403, 'not_your_assessment'],
      );
    }

    // The school allows the secretariat: it annuls, the DSGA still does not.
    expect(
      error(
        await s.secretary.post('/school/register-settings', {
          topicCorrectionDays: 0,
          annulOthersRoles: ['secretary'],
        }),
      )[0],
    ).toBe(403);
    await created(
      principal.client.post('/school/register-settings', {
        topicCorrectionDays: 0,
        annulOthersRoles: ['secretary'],
      }),
    );
    expect((await s.secretary.get('/school/register-settings')).json()).toMatchObject({
      annulOthersRoles: ['secretary'],
    });
    // Left out by an older client, the choice stays.
    await created(principal.client.post('/school/register-settings', { topicCorrectionDays: 0 }));
    expect((await s.secretary.get('/school/register-settings')).json()).toMatchObject({
      annulOthersRoles: ['secretary'],
    });
    expect(error(await cancel(dsga, `/grades/${gradeId}/cancel`))).toEqual([403, 'not_your_grade']);
    await created(cancel(s.secretary, `/grades/${gradeId}/cancel`));
    await created(cancel(s.secretary, `/notes/${noteId}/cancel`));
    // The presidenza always does.
    await created(cancel(principal.client, `/attendance-events/${absenceId}/cancel`));
    await created(cancel(principal.client, `/assessments/${assessmentId}/cancel`));
    await created(
      principal.client.post('/school/register-settings', {
        topicCorrectionDays: 0,
        annulOthersRoles: [],
      }),
    );
  });

  it('keeps derogations and the scrutinio to the council chair and the presidenza', async () => {
    const absence = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-20',
        kind: 'absence',
      }),
    );
    const justification = await created(
      s.parent.client.post('/justifications', {
        attendanceEventId: absence,
        reason: 'visita medica',
      }),
    );
    for (const [role, client] of offices)
      expect([
        role,
        ...error(
          await client.post(`/justifications/${justification}/accept`, {
            countsAsDerogation: true,
          }),
        ),
      ]).toEqual([role, 403, 'derogation_requires_coordinator']);
    await created(
      principal.client.post(`/justifications/${justification}/accept`, {
        countsAsDerogation: true,
      }),
    );

    const periodId = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'semester',
        ordinal: 1,
        name: 'Primo quadrimestre',
        startsOn: '2026-09-14',
        endsOn: '2027-01-31',
      }),
    );
    for (const [role, client] of offices)
      expect([
        role,
        ...error(await client.post('/scrutinies', { periodId, classGroupId: s.classId })),
      ]).toEqual([role, 403, 'council_chair_required']);
    const scrutinyId = await created(
      principal.client.post('/scrutinies', { periodId, classGroupId: s.classId }),
    );
    for (const [role, client] of offices) {
      expect([
        role,
        ...error(
          await client.post(`/scrutinies/${scrutinyId}/grades`, {
            studentId: s.studentId,
            subjectId: s.subjectId,
            grade: 7,
          }),
        ),
      ]).toEqual([role, 403, 'not_your_class']);
      expect([role, ...error(await client.post(`/scrutinies/${scrutinyId}/close`, {}))]).toEqual([
        role,
        403,
        'council_chair_required',
      ]);
    }
    // The office still reads the scrutinio of the class.
    expect((await s.secretary.get(`/scrutinies/${scrutinyId}`)).statusCode).toBe(200);
  });
});
