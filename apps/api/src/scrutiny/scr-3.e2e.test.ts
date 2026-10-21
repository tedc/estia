import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

// TASK SCR-3: togli lo skip e fallo passare.
// The tabellone published to the families of the class (Garante privacy, guidance on school
// outcomes): only «ammesso / non ammesso», no grades, no average, no credit, no debts; visible
// after the chair publishes the closed final scrutinio (`POST /scrutinies/:id/publish`), never
// before. Proposed reading: `GET /classes/:id/published-outcomes`. How a suspended judgement reads
// there is «Da verificare» (decision in docs/decisions.md).
describe.skip('scrutinio: the tabellone published to the families (SCR-3)', () => {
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
});
