import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** A teacher's week and agenda across all their classes, in one call each. */
describe.skipIf(!HAS_TEST_DATABASE)('my timetable and agenda, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    // A second class for the same teacher: 5ª A, the other subject.
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.teacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    const posts = [
      ...(await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json(),
      ...(await s.secretary.get(`/teachings?classGroupId=${s.otherClassId}`)).json(),
    ];
    for (const [i, post] of posts.entries())
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: post.id,
          weekday: 1 + i,
          slot: 2,
          validFrom: '2026-09-01',
        }),
      );
    await created(
      s.teacher.client.post('/assessments', {
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
        date: '2026-11-04',
        kind: 'written',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gathers the week of every class the teacher teaches', async () => {
    const week = (await s.teacher.client.get('/me/timetable?on=2026-10-21')).json();
    expect(
      week.entries.map((e: { className: string; weekday: number }) => [e.className, e.weekday]),
    ).toEqual([
      ['4ª B', 1],
      ['5ª A', 2],
    ]);
    expect(week.weeklyMinutes).toBe(120);
    expect((await s.otherTeacher.client.get('/me/timetable')).json().entries).toEqual([]);
  });

  it('gathers the agenda of those classes', async () => {
    const agenda = (await s.teacher.client.get('/me/agenda?from=2026-11-01&to=2026-11-10')).json();
    expect(agenda.assessments).toMatchObject([
      { classGroupId: s.otherClassId, date: '2026-11-04' },
    ]);
    expect(
      (await s.otherTeacher.client.get('/me/agenda?from=2026-11-01&to=2026-11-10')).json()
        .assessments,
    ).toEqual([]);
  });

  it('is for teachers', async () => {
    expect(error(await s.parent.client.get('/me/timetable'))).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get('/me/agenda'))).toEqual([403, 'role_required']);
  });
});
