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

const DAY = addDays(todayInItaly(), 7);
const at = (time: string) => `${DAY}T${time}:00+01:00`;

/** A real booking: capacity, no double booking, only the teachers of one's own child. */
describe.skipIf(!HAS_TEST_DATABASE)('parent-teacher meetings, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let father: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    father = await addMember(s, 'guardian', 'Papà Verdi');
    await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    // Her brother is in the same class: the father books for him.
    ids.brother = await created(
      s.secretary.post('/students', {
        givenName: 'Marco',
        familyName: 'Verdi',
        birthDate: '2011-02-02',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.brother,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.brother,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    // The other teacher teaches maths in the class too.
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

  it('lets a teacher publish slots that do not overlap', async () => {
    ids.a = await created(
      s.teacher.client.post('/meeting-slots', { startsAt: at('16:00'), durationMinutes: 10 }),
    );
    expect(
      error(
        await s.teacher.client.post('/meeting-slots', {
          startsAt: at('16:05'),
          durationMinutes: 10,
        }),
      ),
    ).toEqual([422, 'slot_overlaps']);
    ids.c = await created(
      s.teacher.client.post('/meeting-slots', {
        startsAt: at('16:10'),
        durationMinutes: 10,
        capacity: 2,
        location: 'Aula 12',
      }),
    );
    ids.maths = await created(
      s.otherTeacher.client.post('/meeting-slots', { startsAt: at('16:05'), durationMinutes: 10 }),
    );
    expect(
      error(
        await s.teacher.client.post('/meeting-slots', {
          startsAt: '2026-01-10T10:00:00+01:00',
          durationMinutes: 10,
        }),
      ),
    ).toEqual([422, 'slot_in_past']);
  });

  it("shows a guardian only the slots of their child's teachers", async () => {
    const stranger = await addMember(s, 'teacher', 'Prof. Neri');
    ids.stranger = await created(
      stranger.client.post('/meeting-slots', { startsAt: at('17:00'), durationMinutes: 10 }),
    );
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    expect(slots.map((x: { id: string }) => x.id)).toEqual([ids.a, ids.maths, ids.c]);
    expect(slots[0]).toMatchObject({
      teacherName: 'Prof. Rossi',
      subjectNames: ['Storia dell’arte'],
      capacity: 1,
      booked: 0,
      myBookingId: null,
    });
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', {
          slotId: ids.stranger,
          studentId: s.studentId,
        }),
      ),
    ).toEqual([403, 'not_your_teacher']);
  });

  it('books once, within capacity, never in two places at once', async () => {
    ids.booking = await created(
      s.parent.client.post('/meeting-bookings', { slotId: ids.a, studentId: s.studentId }),
    );
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', { slotId: ids.a, studentId: s.studentId }),
      ),
    ).toEqual([422, 'already_booked']);
    // Another guardian of the same student cannot book it again.
    expect(
      error(
        await father.client.post('/meeting-bookings', { slotId: ids.a, studentId: s.studentId }),
      ),
    ).toEqual([422, 'already_booked']);
    expect(
      error(
        await father.client.post('/meeting-bookings', { slotId: ids.a, studentId: ids.brother }),
      ),
    ).toEqual([422, 'slot_full']);
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', {
          slotId: ids.maths,
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'booking_overlaps']);
    // Back to back is fine.
    ids.second = await created(
      s.parent.client.post('/meeting-bookings', { slotId: ids.c, studentId: s.studentId }),
    );
  });

  it('shows the teacher who booked', async () => {
    const mine = (await s.teacher.client.get(`/me/meeting-slots?from=${DAY}&to=${DAY}`)).json();
    expect(mine.map((x: { id: string }) => x.id)).toEqual([ids.a, ids.c]);
    expect(mine[0].bookings).toMatchObject([
      { studentName: 'Giulia Verdi', guardianName: 'Mamma Verdi', cancellation: null },
    ]);
  });

  it('frees the place when a booking is cancelled', async () => {
    expect(
      error(
        await father.client.post(`/meeting-bookings/${ids.booking}/cancel`, {
          reason: 'non la mia',
        }),
      ),
    ).toEqual([403, 'not_your_booking']);
    await created(
      s.parent.client.post(`/meeting-bookings/${ids.booking}/cancel`, {
        reason: 'impegno di lavoro',
      }),
    );
    await created(
      father.client.post('/meeting-bookings', { slotId: ids.a, studentId: s.studentId }),
    );
  });

  it('cancels a slot with its bookings', async () => {
    expect(
      error(
        await s.otherTeacher.client.post(`/meeting-slots/${ids.c}/cancel`, { reason: 'non mio' }),
      ),
    ).toEqual([403, 'not_your_slot']);
    await created(
      s.teacher.client.post(`/meeting-slots/${ids.c}/cancel`, { reason: 'consiglio di classe' }),
    );
    const mine = (await s.teacher.client.get(`/me/meeting-slots?from=${DAY}&to=${DAY}`)).json();
    expect(mine.find((x: { id: string }) => x.id === ids.c).bookings[0].cancellation).toMatchObject(
      {
        reason: 'consiglio di classe',
      },
    );
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    expect(slots.map((x: { id: string }) => x.id)).not.toContain(ids.c);
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', { slotId: ids.c, studentId: s.studentId }),
      ),
    ).toEqual([422, 'slot_cancelled']);
  });

  it('is booked by guardians only, for their own children', async () => {
    expect(
      error(
        await s.teacher.client.post('/meeting-bookings', { slotId: ids.a, studentId: s.studentId }),
      ),
    ).toEqual([403, 'role_required']);
    const otherStudent = await created(
      s.secretary.post('/students', {
        givenName: 'Altro',
        familyName: 'Studente',
        birthDate: '2010-01-01',
      }),
    );
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', { slotId: ids.a, studentId: otherStudent }),
      ),
    ).toEqual([403, 'not_your_student']);
    expect(error(await s.parent.client.get(`/students/${otherStudent}/meeting-slots`))).toEqual([
      403,
      'not_your_student',
    ]);
  });
});
