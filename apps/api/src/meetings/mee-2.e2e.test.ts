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
import { todayInItaly } from '../common/access';
import { addDays } from '../common/dates';

const DAY = addDays(todayInItaly(), 14);

// TASK MEE-2: togli lo skip e fallo passare
/**
 * The general meetings (colloqui generali): the presidenza opens an afternoon for some classes
 * (`POST /meeting-days`), which publishes the blocks of every teacher of those classes; a family
 * books at most one block per teacher and per child that afternoon.
 */
describe.skipIf(!HAS_TEST_DATABASE)('general meetings afternoon (MEE-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Client;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = (await addMember(s, 'principal', 'Dirigente')).client;
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('publishes the blocks of every teacher of the class', async () => {
    const day = {
      date: DAY,
      from: '15:00',
      to: '16:00',
      blockMinutes: 10,
      classGroupIds: [s.classId],
      location: 'Palestra',
    };
    expect(error(await s.teacher.client.post('/meeting-days', day))).toEqual([
      403,
      'role_required',
    ]);
    const response = (await principal.post('/meeting-days', day)).json();
    expect(response).toMatchObject({ id: expect.any(String), teachers: 2, slots: 12 });
    ids.day = response.id;
    const bookable = (await s.parent.client.get(`/students/${s.studentId}/meeting-slots`)).json();
    const teachers = new Set(bookable.map((x: { teacherId: string }) => x.teacherId));
    expect(teachers).toEqual(new Set([s.teacher.userId, s.otherTeacher.userId]));
    type Slot = { id: string; teacherId: string; startsAt: string };
    const first = bookable.find((x: Slot) => x.teacherId === s.teacher.userId) as Slot;
    ids.first = first.id;
    ids.second = bookable.filter(
      (x: { teacherId: string }) => x.teacherId === s.teacher.userId,
    )[1].id;
    // A maths block at another time than the first one.
    ids.maths = bookable.find(
      (x: Slot) => x.teacherId === s.otherTeacher.userId && x.startsAt !== first.startsAt,
    ).id;
  });

  it.skip('lets a family book one block per teacher that afternoon', async () => {
    await created(
      s.parent.client.post('/meeting-bookings', { slotId: ids.first, studentId: s.studentId }),
    );
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', {
          slotId: ids.second,
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'one_per_teacher']);
    // Another teacher, another block: allowed (not at the same time).
    await created(
      s.parent.client.post('/meeting-bookings', { slotId: ids.maths, studentId: s.studentId }),
    );
  });
});
