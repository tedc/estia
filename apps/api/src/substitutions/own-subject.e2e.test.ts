import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** A substitute may do their own subject: the hour then counts for it, not for the absent one. */
describe.skipIf(!HAS_TEST_DATABASE)('substitute doing their own subject', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const vicePrincipal = await addMember(s, 'vice_principal', 'Vicepreside');
    // Prof. Bianchi teaches maths in 5ª A.
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      vicePrincipal.client.post('/substitutions', {
        teachingId: posts[0].id,
        date: DAY,
        slot: 3,
        substituteId: s.otherTeacher.userId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  const lesson = (subjectId: string) =>
    s.otherTeacher.client.post('/lessons', {
      classGroupId: s.classId,
      subjectId,
      date: DAY,
      slot: 3,
      topic: 'Equazioni di primo grado',
    });

  it('signs with their own subject, which the lesson counts for', async () => {
    const latin = await created(s.secretary.post('/subjects', { name: 'Latino' }));
    expect(error(await lesson(latin))).toEqual([400, 'substitution_subject_mismatch']);
    await created(lesson(s.otherSubjectId));
    const [recorded] = (
      await s.teacher.client.get(`/classes/${s.classId}/lessons?from=${DAY}&to=${DAY}`)
    ).json();
    expect(recorded).toMatchObject({
      subjectId: s.otherSubjectId,
      signatures: [{ teacherId: s.otherTeacher.userId, role: 'substitute' }],
    });
  });

  it('no longer asks the substitute to sign the covered hour', async () => {
    const today = (await s.otherTeacher.client.get(`/me/today?date=${DAY}`)).json();
    expect(
      today.unsignedHours.filter((u: { classGroupId: string }) => u.classGroupId === s.classId),
    ).toEqual([]);
  });
});
