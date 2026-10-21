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

/** Withdrawn by 15 March: out of the scrutinio; later: in it, with the year not valid (SEG-3). */
describe.skipIf(!HAS_TEST_DATABASE)('withdrawal and the final scrutinio, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const student = async (givenName: string) => {
    const id = await created(
      s.secretary.post('/students', { givenName, familyName: 'Prova', birthDate: '2010-01-01' }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: id,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    return id;
  };
  const withdraw = async (studentId: string, endsOn: string) => {
    const enrollments = (await s.secretary.get(`/students/${studentId}/enrollments`)).json();
    await created(
      s.secretary.post(`/enrollments/${enrollments[0].id}/end`, { endsOn, reason: 'withdrawn' }),
    );
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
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
    ids.periodId = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'other',
        ordinal: 1,
        name: 'Anno',
        startsOn: '2026-09-14',
        endsOn: '2027-06-10',
      }),
    );
    ids.early = await student('Elena');
    ids.late = await student('Luca');
    await withdraw(ids.early, '2027-03-15');
    await withdraw(ids.late, '2027-04-20');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('keeps out who withdrew by 15 March and scrutinises the others, the year not valid', async () => {
    ids.scrutiny = await created(
      coordinator.client.post('/scrutinies', { periodId: ids.periodId, classGroupId: s.classId }),
    );
    const board = (await coordinator.client.get(`/scrutinies/${ids.scrutiny}/board`)).json();
    const byId = new Map(
      board.students.map((p: { studentId: string; validity: string }) => [p.studentId, p.validity]),
    );
    expect(byId.has(ids.early)).toBe(false);
    expect(byId.get(ids.late)).toBe('over_limit');
    expect(byId.get(s.studentId)).not.toBe('over_limit');

    // Excluded from the scrutinio: no grades needed, the only outcome is «year not valid».
    expect(
      error(
        await coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
          studentId: ids.late,
          outcome: 'admitted',
        }),
      ),
    ).toEqual([400, 'year_not_valid_required']);
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
        studentId: ids.late,
        outcome: 'year_not_valid',
      }),
    );
    // The others still need their grades before the scrutinio closes.
    expect(error(await coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}))).toEqual([
      422,
      'scrutiny_incomplete',
    ]);
    // Once they have them, it closes: the excluded one without grades, average or credit.
    const grade = (client: Client, subjectId: string) =>
      created(
        client.post(`/scrutinies/${ids.scrutiny}/grades`, {
          studentId: s.studentId,
          subjectId,
          grade: 7,
        }),
      );
    await grade(s.teacher.client, s.subjectId);
    await grade(coordinator.client, s.otherSubjectId);
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/behaviour`, {
        studentId: s.studentId,
        grade: 8,
      }),
    );
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
        studentId: s.studentId,
        outcome: 'admitted',
      }),
    );
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}));
    const closed = (await coordinator.client.get(`/scrutinies/${ids.scrutiny}/board`)).json();
    expect(
      closed.students.find((p: { studentId: string }) => p.studentId === ids.late),
    ).toMatchObject({ outcome: 'year_not_valid', finalAverage: null, credit: null });
  });
});
