import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

// TASK REG-7: togli lo skip e fallo passare
/**
 * A substitute may teach their own subject in the absent teacher's hour, when the presidenza says
 * so on the substitution (`subjectId`, a subject the substitute teaches in the school): the lesson
 * is signed with that subject and counts for it, not for the absent teacher's.
 */
describe.skipIf(!HAS_TEST_DATABASE)('substitute teaching their own subject (REG-7)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vicePrincipal: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vicePrincipal = await addMember(s, 'vice_principal', 'Vicepreside');
    // The substitute teaches Matematica in another class.
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    ids.artPost = posts.find((p: { subjectId: string }) => p.subjectId === s.subjectId).id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('accepts only a subject the substitute teaches', async () => {
    const substitution = (subjectId: string) => ({
      teachingId: ids.artPost,
      date: DAY,
      slot: 3,
      substituteId: s.otherTeacher.userId,
      subjectId,
    });
    const religion = await created(s.secretary.post('/subjects', { name: 'Religione' }));
    expect(
      error(await vicePrincipal.client.post('/substitutions', substitution(religion))),
    ).toEqual([400, 'subject_not_taught_by_substitute']);
    ids.substitution = await created(
      vicePrincipal.client.post('/substitutions', substitution(s.otherSubjectId)),
    );
    const [mine] = (
      await s.otherTeacher.client.get(`/me/substitutions?from=${DAY}&to=${DAY}`)
    ).json();
    expect(mine).toMatchObject({ id: ids.substitution, subjectId: s.otherSubjectId });
  });

  it.skip('signs the hour with the substitute’s subject, which the lesson counts for', async () => {
    const lesson = (subjectId: string) =>
      s.otherTeacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId,
        date: DAY,
        slot: 3,
        topic: 'Equazioni di primo grado',
      });
    expect(error(await lesson(s.subjectId))).toEqual([400, 'substitution_subject_mismatch']);
    await created(lesson(s.otherSubjectId));
    const [row] = (
      await s.teacher.client.get(`/classes/${s.classId}/lessons?from=${DAY}&to=${DAY}`)
    ).json();
    expect(row).toMatchObject({
      subjectId: s.otherSubjectId,
      signatures: [{ teacherId: s.otherTeacher.userId, role: 'substitute' }],
    });
  });
});
