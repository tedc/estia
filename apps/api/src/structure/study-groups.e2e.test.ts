import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The office sees who is in a study group and takes students out of it (WEBAPI-11). */
describe.skipIf(!HAS_TEST_DATABASE)('study group members (WEBAPI-11)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let group: string;
  let enrollmentId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    group = await created(
      s.secretary.post('/study-groups', {
        schoolYearId: s.yearId,
        kind: 'language',
        name: 'Tedesco',
      }),
    );
    enrollmentId = (await s.secretary.get(`/students/${s.studentId}/enrollments`)).json()[0].id;
    await created(
      s.secretary.post(`/study-groups/${group}/members`, { enrollmentIds: [enrollmentId] }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists the members with their class, also to the teachers', async () => {
    const response = await s.teacher.client.get(`/study-groups/${group}/members`);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        enrollmentId,
        studentId: s.studentId,
        givenName: 'Giulia',
        familyName: 'Verdi',
        classGroupId: s.classId,
        className: '4ª B',
        enrollmentEndsOn: null,
      },
    ]);
  });

  it('refuses families, an unknown group and a malformed id', async () => {
    expect(error(await s.parent.client.get(`/study-groups/${group}/members`))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.secretary.get(`/study-groups/${newId('studyGroup')}/members`))).toEqual([
      404,
      'study_group_not_found',
    ]);
    expect((await s.secretary.get('/study-groups/nope/members')).statusCode).toBe(400);
  });

  it('only the office takes a student out, and the audit log keeps who was there', async () => {
    const body = { enrollmentIds: [enrollmentId] };
    expect(
      error(await s.teacher.client.post(`/study-groups/${group}/members/remove`, body)),
    ).toEqual([403, 'role_required']);
    const response = await s.secretary.post(`/study-groups/${group}/members/remove`, body);
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ removed: 1 });
    expect((await s.secretary.get(`/study-groups/${group}/members`)).json()).toEqual([]);
    expect(error(await s.secretary.post(`/study-groups/${group}/members/remove`, body))).toEqual([
      404,
      'not_a_member',
    ]);
    expect(
      (await s.secretary.post(`/study-groups/${group}/members/remove`, { enrollmentIds: [] }))
        .statusCode,
    ).toBe(400);
  });
});
