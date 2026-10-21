import { periods, scrutinies, scrutinyStudents } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK SEG-1: togli lo skip e fallo passare.
// The passage to the next year may also copy, on request, the teaching posts and the weekly
// timetable of each class onto the class it becomes (4ª B → 5ª B): new options of
// `RolloverRequestSchema` (`copyTeachings`, `copyTimetable`, default false), listed in the
// preview before anything is written. A post whose class does not continue (a fifth year) is not
// copied. The timetable copied starts on the first day of the new year.
describe.skip('rollover: copying posts and timetable (SEG-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const request = {
    label: '2027/28',
    startsOn: '2027-09-01',
    endsOn: '2028-08-31',
    copyTeachings: true,
    copyTimetable: true,
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const [teaching] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: teaching.id,
        weekday: 1,
        slot: 2,
        validFrom: '2026-09-14',
      }),
    );
    // A closed final scrutinio: the student of 4ª B is admitted (as in secretariat.e2e.test.ts).
    const periodId = newId('period');
    await h.owner.db.insert(periods).values({
      id: periodId,
      schoolId: s.schoolId,
      schoolYearId: s.yearId,
      kind: 'other',
      ordinal: 1,
      name: 'Anno',
      startsOn: '2026-09-14',
      endsOn: '2027-06-10',
    });
    const scrutinyId = newId('scrutiny');
    await h.owner.db.insert(scrutinies).values({
      id: scrutinyId,
      schoolId: s.schoolId,
      periodId,
      classGroupId: s.classId,
      isFinal: true,
      openedBy: s.teacher.userId,
    });
    await h.owner.db.insert(scrutinyStudents).values({
      schoolId: s.schoolId,
      scrutinyId,
      studentId: s.studentId,
      outcome: 'admitted',
    });
    await h.owner.db
      .update(scrutinies)
      .set({ closedAt: new Date(), closedBy: s.teacher.userId })
      .where(eq(scrutinies.id, scrutinyId));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('shows the posts and hours it would copy in the preview', async () => {
    expect(
      error(await s.teacher.client.post(`/school-years/${s.yearId}/rollover/preview`, request)),
    ).toEqual([403, 'role_required']);
    const preview = (
      await s.secretary.post(`/school-years/${s.yearId}/rollover/preview`, request)
    ).json();
    expect(preview.teachings).toEqual([
      {
        fromClass: '4ª B',
        toClass: '5ª B',
        subjectName: 'Storia dell’arte',
        teacherName: 'Prof. Rossi',
        timetableHours: 1,
      },
    ]);
  });

  it('copies them onto the new class when asked', async () => {
    const result = (await s.secretary.post(`/school-years/${s.yearId}/rollover`, request)).json();
    expect(result).toMatchObject({ teachings: 1, timetableEntries: 1 });
    const classes = (await s.secretary.get(`/classes?schoolYearId=${result.schoolYearId}`)).json();
    const fifth = classes.find(
      (c: { level: number; section: string }) => c.level === 5 && c.section === 'B',
    );
    const posts = (await s.secretary.get(`/teachings?classGroupId=${fifth.id}`)).json();
    expect(posts).toMatchObject([{ teacherId: s.teacher.userId, subjectId: s.subjectId }]);
    const timetable = (await s.secretary.get(`/classes/${fifth.id}/timetable`)).json();
    expect(JSON.stringify(timetable)).toContain('2027-09-01');
  });
});
