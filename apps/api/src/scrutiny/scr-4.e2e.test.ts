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

// TASK SCR-4: togli lo skip e fallo passare.
// The report card as a PDF, from the same data as `GET /scrutinies/:id/report-cards/:studentId`
// and with the same access (`relationToStudent`): proposed endpoint
// `GET /scrutinies/:id/report-cards/:studentId/pdf`, only for a closed scrutinio. No new
// dependency without a decision in docs/decisions.md (a minimal PDF writer is enough).
describe.skip('scrutinio: the report card as a PDF (SCR-4)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const pdf = (client: Client, studentId: string) =>
    client.get(`/scrutinies/${ids.scrutiny}/report-cards/${studentId}/pdf`);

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
    ids.classmate = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-06-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.classmate,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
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
    for (const studentId of [s.studentId, ids.classmate as string]) {
      for (const [client, subjectId] of [
        [s.teacher.client, s.subjectId],
        [coordinator.client, s.otherSubjectId],
      ] as const)
        await created(
          client.post(`/scrutinies/${ids.scrutiny}/grades`, { studentId, subjectId, grade: 7 }),
        );
      await created(
        coordinator.client.post(`/scrutinies/${ids.scrutiny}/behaviour`, { studentId, grade: 8 }),
      );
      await created(
        coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
          studentId,
          outcome: 'admitted',
        }),
      );
    }
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is not there while the scrutinio is open', async () => {
    expect(error(await pdf(s.parent.client, s.studentId))).toEqual([422, 'scrutiny_open']);
  });

  it('is downloaded by the family once closed, and refused for another student', async () => {
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}));
    const response = await pdf(s.parent.client, s.studentId);
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toMatch(/^attachment; filename="pagella-/);
    expect(response.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(error(await pdf(s.parent.client, ids.classmate as string))).toEqual([
      403,
      'not_your_student',
    ]);
  });
});
