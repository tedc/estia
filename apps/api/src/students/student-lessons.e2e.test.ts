import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** «Fatto in classe»: the topics and homework of a student's lessons, for the family. */
describe.skipIf(!HAS_TEST_DATABASE)('lessons of a student, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await created(
      s.teacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: '2026-10-19',
        slot: 1,
        topic: 'Il Romanico',
        assignments: [{ dueOn: '2026-10-26', text: 'Leggere le pagine 40-45' }],
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('shows the family what was done in class, with the homework', async () => {
    const lessons = (
      await s.parent.client.get(`/students/${s.studentId}/lessons?from=2026-10-19&to=2026-10-25`)
    ).json();
    expect(lessons).toEqual([
      expect.objectContaining({
        date: '2026-10-19',
        subjectName: 'Storia dell’arte',
        topic: 'Il Romanico',
        assignments: [{ dueOn: '2026-10-26', text: 'Leggere le pagine 40-45' }],
      }),
    ]);
    expect(lessons[0].signedBy).toBeUndefined();
  });

  it('is for the student, their family and their teachers only', async () => {
    const url = `/students/${s.studentId}/lessons?from=2026-10-19&to=2026-10-25`;
    const stranger = await addMember(s, 'guardian', 'Altro genitore');
    expect(error(await stranger.client.get(url))).toEqual([403, 'not_your_student']);
    expect(error(await s.otherTeacher.client.get(url))).toEqual([403, 'not_your_student']);
    expect((await s.teacher.client.get(url)).statusCode).toBe(200);
    expect(
      error(
        await s.parent.client.get(`/students/${s.studentId}/lessons?from=2026-01-01&to=2026-12-31`),
      ),
    ).toEqual([400, 'validation_failed']);
  });
});
