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

// A day still ahead, inside the test school year: a meeting day in the past is refused.
const DAY = '2027-03-04';
const NEXT = '2027-03-11';

/** Colloqui generali: an afternoon with every teacher of the class, one booking per teacher. */
describe.skipIf(!HAS_TEST_DATABASE)('general meeting afternoon', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Client;
  const day = {
    date: DAY,
    from: '15:00',
    to: '16:00',
    blockMinutes: 15,
    location: 'Palestra',
  };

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

  it('gives every teacher of the class the same blocks, organised by the office', async () => {
    expect(error(await s.teacher.client.post('/meeting-days', day))).toEqual([
      403,
      expect.any(String),
    ]);
    const result = (
      await s.secretary.post('/meeting-days', { ...day, classGroupIds: [s.classId] })
    ).json();
    expect(result.ids).toHaveLength(8);
  });

  it('lets a family book a block with each teacher', async () => {
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    const of = (teacherId: string) =>
      slots.filter((x: { teacherId: string }) => x.teacherId === teacherId);
    expect(of(s.teacher.userId)).toHaveLength(4);
    expect(of(s.otherTeacher.userId)).toHaveLength(4);
    const book = (slotId: string) =>
      s.parent.client.post('/meeting-bookings', { slotId, studentId: s.studentId });
    await created(book(of(s.teacher.userId)[0].id));
    await created(book(of(s.otherTeacher.userId)[1].id));
  });

  // One block per teacher and per child on a general afternoon, by default (MEE-2).
  it('refuses a second block with the same teacher on the general day', async () => {
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    const mine = slots.filter((x: { teacherId: string }) => x.teacherId === s.teacher.userId);
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', {
          slotId: mine[2].id,
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'one_per_teacher']);
  });

  it('frees the teacher again when the booking is cancelled', async () => {
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    type Slot = { id: string; teacherId: string; myBookingId: string | null };
    const mine = slots.filter((x: Slot) => x.teacherId === s.teacher.userId);
    expect(mine.every((x: { meetingDayId: string | null }) => x.meetingDayId)).toBe(true);
    const booking = mine.find((x: Slot) => x.myBookingId)?.myBookingId as string;
    await created(
      s.parent.client.post(`/meeting-bookings/${booking}/cancel`, { reason: 'Cambio orario' }),
    );
    await created(
      s.parent.client.post('/meeting-bookings', { slotId: mine[2].id, studentId: s.studentId }),
    );
  });

  it('allows as many blocks per teacher as the school chooses, each afternoon as published', async () => {
    expect((await s.secretary.get('/school/meeting-settings')).json()).toEqual({
      meetingDayBlocksPerTeacher: 1,
    });
    expect(
      error(await s.secretary.post('/school/meeting-settings', { meetingDayBlocksPerTeacher: 2 })),
    ).toEqual([403, 'role_required']);
    await created(principal.post('/school/meeting-settings', { meetingDayBlocksPerTeacher: 2 }));
    const result = (
      await s.secretary.post('/meeting-days', {
        ...day,
        date: NEXT,
        classGroupIds: [s.classId],
      })
    ).json();
    expect(result).toMatchObject({ teachers: 2, slots: 8, blocksPerTeacher: 2 });
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${NEXT}&to=${NEXT}`)
    ).json();
    const mine = slots.filter((x: { teacherId: string }) => x.teacherId === s.teacher.userId);
    const book = (slotId: string) =>
      s.parent.client.post('/meeting-bookings', { slotId, studentId: s.studentId });
    await created(book(mine[0].id));
    await created(book(mine[1].id));
    expect(error(await book(mine[2].id))).toEqual([422, 'one_per_teacher']);
    // The first afternoon keeps the one block it was published with.
    const first = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    const free = first.find(
      (x: { teacherId: string; myBookingId: string | null }) =>
        x.teacherId === s.teacher.userId && !x.myBookingId,
    );
    expect(error(await book(free.id))).toEqual([422, 'one_per_teacher']);
  });

  it('lets only the presidenza publish an afternoon with another number than the school', async () => {
    expect(
      error(
        await s.secretary.post('/meeting-days', {
          ...day,
          date: '2027-03-18',
          classGroupIds: [s.classId],
          blocksPerTeacher: 5,
        }),
      ),
    ).toEqual([403, 'role_required']);
  });

  it('lists the afternoons for the presidenza and the office, not for the teachers', async () => {
    expect(error(await s.teacher.client.get('/meeting-days'))).toEqual([403, 'role_required']);
    const days = (await principal.get(`/meeting-days?from=${DAY}&to=${NEXT}`)).json();
    expect(days).toMatchObject([
      { date: NEXT, blocksPerTeacher: 2, teachers: 2, slots: 8, booked: 2 },
      { date: DAY, blocksPerTeacher: 1, teachers: 2, slots: 8, booked: 2 },
    ]);
  });
});
