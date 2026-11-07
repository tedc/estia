import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The data of the timetable generator (ORA-2): week, loads, hours away and wishes. */
describe.skipIf(!HAS_TEST_DATABASE)('timetable generator data, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let teachingId: string;
  let supportId: string;
  let labId: string;
  const week = () => ({
    schoolYearId: s.yearId,
    days: [5, 1, 2, 3, 4],
    morningSlots: 6,
    afternoonDays: [2, 4],
    afternoonSlots: 2,
    profile: 'professionale',
    acceptsWishes: true,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const planning = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    teachingId = planning.posts[0].teachingId;
    supportId = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
        kind: 'support',
      }),
    );
    labId = await created(s.secretary.post('/resources', { kind: 'lab', name: 'Cucina 1' }));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts empty and lists the posts to place, without support', async () => {
    const planning = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    expect(planning.settings).toBeNull();
    expect(planning.posts).toHaveLength(1);
    expect(planning.posts[0]).toMatchObject({ teacherName: 'Prof. Rossi', load: null });
    expect(planning.posts.some((p: { teachingId: string }) => p.teachingId === supportId)).toBe(
      false,
    );
  });

  it('saves the school week, then changes it in place', async () => {
    expect(
      error(
        await s.secretary.post('/timetable-generator/settings', { ...week(), afternoonDays: [6] }),
      ),
    ).toEqual([400, 'afternoon_outside_week']);
    const first = await created(s.secretary.post('/timetable-generator/settings', week()));
    const again = await created(
      s.secretary.post('/timetable-generator/settings', { ...week(), weights: { block: 50 } }),
    );
    expect(again).toBe(first);
    const { settings } = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    expect(settings).toMatchObject({
      days: [1, 2, 3, 4, 5],
      afternoonDays: [2, 4],
      profile: 'professionale',
      acceptsWishes: true,
      weights: { block: 50 },
    });
  });

  it('gives a post its weekly hours, block and lab, never to support', async () => {
    await created(
      s.secretary.post(`/timetable-generator/loads/${teachingId}`, {
        weeklyHours: 4,
        blockSize: 2,
        roomIds: [labId],
      }),
    );
    expect(
      error(
        await s.secretary.post(`/timetable-generator/loads/${teachingId}`, {
          weeklyHours: 4,
          blockSize: 3,
          maxPerDay: 2,
        }),
      ),
    ).toEqual([400, 'block_over_max']);
    expect(
      error(await s.secretary.post(`/timetable-generator/loads/${supportId}`, { weeklyHours: 4 })),
    ).toEqual([422, 'support_not_generated']);
    const planning = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    expect(planning.posts[0].load).toEqual({
      weeklyHours: 4,
      blockSize: 2,
      maxPerDay: null,
      roomIds: [labId],
    });
    expect(planning.rooms).toEqual([{ id: labId, kind: 'lab', name: 'Cucina 1' }]);
    expect(planning.classHours).toEqual([
      expect.objectContaining({ classGroupId: s.classId, hours: 4 }),
    ]);
  });

  it('keeps the hours away and the wishes of a teacher, inside the school week', async () => {
    const path = `/timetable-generator/teachers/${s.teacher.userId}`;
    expect(
      error(
        await s.secretary.post(path, {
          schoolYearId: s.yearId,
          unavailable: [{ day: 1, slot: 7 }],
        }),
      ),
    ).toEqual([400, 'unavailable_outside_week']);
    expect(
      error(await s.secretary.post(path, { schoolYearId: s.yearId, freeDayAmong: [6] })),
    ).toEqual([400, 'free_day_outside_week']);
    expect(
      error(
        await s.secretary.post(`/timetable-generator/teachers/${s.parent.userId}`, {
          schoolYearId: s.yearId,
        }),
      ),
    ).toEqual([400, 'not_a_teacher']);
    await created(
      s.secretary.post(path, {
        schoolYearId: s.yearId,
        unavailable: [{ day: 2, slot: 8 }],
        freeDayAmong: [5, 1],
        startFrom: 2,
      }),
    );
    const { teachers } = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    const rossi = teachers.find((t: { teacherId: string }) => t.teacherId === s.teacher.userId);
    expect(rossi.terms).toMatchObject({
      unavailable: [{ day: 2, slot: 8 }],
      freeDayAmong: [1, 5],
      startFrom: 2,
      endBy: null,
    });
    expect(rossi.terms.wishesSentAt).not.toBeNull();
  });

  it('is for the office and the presidenza only', async () => {
    expect(
      error(await s.teacher.client.get(`/timetable-generator?schoolYearId=${s.yearId}`)),
    ).toEqual([403, 'role_required']);
    expect(error(await s.teacher.client.post('/timetable-generator/settings', week()))).toEqual([
      403,
      'role_required',
    ]);
  });
});
