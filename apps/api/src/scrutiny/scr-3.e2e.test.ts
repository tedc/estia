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

// The tabellone published to the families of the class (Garante privacy, guidance on school
// outcomes): only «ammesso / non ammesso», no grades, no average, no credit, no debts; visible
// after the chair publishes the closed final scrutinio (`POST /scrutinies/:id/publish`), never
// before. Read with `GET /classes/:id/published-outcomes`. How a suspended judgement reads there
// and for how many days the tabellone stays visible are choices of the school
// (`/school/tabellone-settings`, «Da verificare» in docs/decisions.md).
describe.skipIf(!HAS_TEST_DATABASE)('scrutinio: the tabellone for the families (SCR-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  let otherParent: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    coordinator = await addMember(s, 'class_coordinator', 'Prof. Gialli');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    // A family of another class: never sees this tabellone.
    const outsider = await created(
      s.secretary.post('/students', {
        givenName: 'Sara',
        familyName: 'Monti',
        birthDate: '2009-02-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: outsider,
        classGroupId: s.otherClassId,
        startsOn: '2026-09-15',
      }),
    );
    otherParent = await addMember(s, 'guardian', 'Mamma Monti');
    await created(
      s.secretary.post('/guardianships', {
        studentId: outsider,
        userId: otherParent.userId,
        relationship: 'mother',
      }),
    );
    const period = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'other',
        ordinal: 1,
        name: 'Anno',
        startsOn: '2026-09-14',
        endsOn: '2027-06-10',
      }),
    );
    ids.scrutiny = await created(
      coordinator.client.post('/scrutinies', { periodId: period, classGroupId: s.classId }),
    );
    for (const [client, subjectId] of [
      [s.teacher.client, s.subjectId],
      [coordinator.client, s.otherSubjectId],
    ] as const)
      await created(
        client.post(`/scrutinies/${ids.scrutiny}/grades`, {
          studentId: s.studentId,
          subjectId,
          grade: 7,
        }),
      );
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
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is published by the chair, only once the scrutinio is closed', async () => {
    expect(error(await coordinator.client.post(`/scrutinies/${ids.scrutiny}/publish`, {}))).toEqual(
      [422, 'scrutiny_open'],
    );
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}));
    expect(error(await s.parent.client.get(`/classes/${s.classId}/published-outcomes`))).toEqual([
      404,
      'outcomes_not_published',
    ]);
    expect(error(await s.teacher.client.post(`/scrutinies/${ids.scrutiny}/publish`, {}))).toEqual([
      403,
      'council_chair_required',
    ]);
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/publish`, {}));
  });

  it('shows the families of the class only admitted or not, never the grades', async () => {
    const response = await s.parent.client.get(`/classes/${s.classId}/published-outcomes`);
    expect(response.statusCode).toBe(200);
    const tabellone = response.json();
    expect(tabellone.students).toEqual([
      {
        studentId: s.studentId,
        givenName: 'Giulia',
        familyName: 'Verdi',
        outcome: 'admitted',
      },
    ]);
    expect(JSON.stringify(tabellone)).not.toMatch(/grade|average|credit|debt/i);
    expect(error(await otherParent.client.get(`/classes/${s.classId}/published-outcomes`))).toEqual(
      [403, 'not_your_class'],
    );
  });

  it('is published once, and the council sees when', async () => {
    expect(error(await coordinator.client.post(`/scrutinies/${ids.scrutiny}/publish`, {}))).toEqual(
      [422, 'outcomes_already_published'],
    );
    const board = (await coordinator.client.get(`/scrutinies/${ids.scrutiny}/board`)).json();
    expect(board.publishedAt).toEqual(expect.any(String));
  });

  it('follows the choices of the school, changed by the presidenza only', async () => {
    const path = '/school/tabellone-settings';
    expect((await s.teacher.client.get(path)).json()).toEqual({
      suspension: 'shown',
      visibleDays: null,
    });
    const principal = await addMember(s, 'principal', 'Dirigente');
    const chosen = { suspension: 'pending', visibleDays: 15 };
    expect(error(await s.teacher.client.post(path, chosen))).toEqual([403, 'role_required']);
    expect(error(await principal.client.post(path, { ...chosen, visibleDays: 0 }))[0]).toBe(400);
    await created(principal.client.post(path, chosen));
    expect((await s.teacher.client.get(path)).json()).toEqual(chosen);
    // Published a moment ago: still visible within the 15 days.
    const response = await s.parent.client.get(`/classes/${s.classId}/published-outcomes`);
    expect(response.statusCode).toBe(200);
  });
});
