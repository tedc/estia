import { periods, scrutinies, scrutinyStudents } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, type SchoolFixture, setUpSchool } from '../../test/school';

/** The passage to the new year can copy teaching posts and timetable to the new classes. */
describe.skipIf(!HAS_TEST_DATABASE)('rollover copying teachings and timetable', () => {
  let h: Harness;
  let s: SchoolFixture;
  const request = { label: '2027/28', startsOn: '2027-09-01', endsOn: '2028-08-31' };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const [art] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: art.id,
        weekday: 1,
        slot: 1,
        validFrom: '2026-09-14',
      }),
    );
    // A closed final scrutinio admitting Giulia (written directly: its flow is tested elsewhere).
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

  it('previews what each new class receives, only when asked', async () => {
    const plain = (
      await s.secretary.post(`/school-years/${s.yearId}/rollover/preview`, request)
    ).json();
    expect(plain.copies).toEqual([]);
    const preview = (
      await s.secretary.post(`/school-years/${s.yearId}/rollover/preview`, {
        ...request,
        copyTeachings: true,
        copyTimetable: true,
      })
    ).json();
    expect(preview.copies).toEqual([
      { toClass: '5ª B', fromClass: '4ª B', teachings: 1, timetableEntries: 1 },
    ]);
  });

  it('copies the posts and their hours to the new class', async () => {
    const result = (
      await s.secretary.post(`/school-years/${s.yearId}/rollover`, {
        ...request,
        copyTeachings: true,
        copyTimetable: true,
      })
    ).json();
    expect(result).toMatchObject({ classes: 1, enrollments: 1, teachings: 1, timetableEntries: 1 });
    const history = (await s.secretary.get(`/students/${s.studentId}/enrollments`)).json();
    const next = history.find((e: { schoolYearLabel: string }) => e.schoolYearLabel === '2027/28');
    const posts = (await s.secretary.get(`/teachings?classGroupId=${next.classGroupId}`)).json();
    expect(posts).toMatchObject([{ teacherId: s.teacher.userId, subjectId: s.subjectId }]);
    const timetable = (
      await s.secretary.get(`/classes/${next.classGroupId}/timetable?on=2027-09-06`)
    ).json();
    expect(timetable.entries).toMatchObject([
      { weekday: 1, slot: 1, validFrom: '2027-09-01', teacherId: s.teacher.userId },
    ]);
  });
});
