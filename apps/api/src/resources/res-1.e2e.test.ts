import { isoWeekday } from '@registro/domain';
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

// The next Tuesday at least eight days ahead: a week before it is still in the future.
let tuesday = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
while (isoWeekday(tuesday) !== 2)
  tuesday = new Date(Date.parse(tuesday) + 86_400_000).toISOString().slice(0, 10);
const plusWeeks = (weeks: number) =>
  new Date(Date.parse(tuesday) + weeks * 7 * 86_400_000).toISOString().slice(0, 10);

// Recurring bookings («ogni martedì» until a date), all or nothing; a resource the administration
// marks as needing approval (bookings pending until approved); and the timetable: a lab used by a
// lesson of the timetable (a timetable entry with the resource) is not bookable in that hour.
describe.skipIf(!HAS_TEST_DATABASE)('recurring bookings, approval and timetable (RES-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let lab: string;
  let hall: string;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    lab = await created(
      s.secretary.post('/resources', { kind: 'lab', name: 'Laboratorio di chimica', capacity: 24 }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('books every Tuesday until a date, all or nothing', async () => {
    const weekly = await s.teacher.client.post(`/resources/${lab}/bookings`, {
      startsAt: `${tuesday}T10:00:00+01:00`,
      endsAt: `${tuesday}T11:00:00+01:00`,
      purpose: 'Esercitazioni di chimica',
      classGroupId: s.classId,
      repeat: { every: 'week', until: plusWeeks(3) },
    });
    expect(weekly.statusCode).toBe(201);
    expect(weekly.json().ids).toHaveLength(4);
    // One of the four Tuesdays is taken: nothing is booked.
    const clash = await s.otherTeacher.client.post(`/resources/${lab}/bookings`, {
      startsAt: `${plusWeeks(-1)}T10:30:00+01:00`,
      endsAt: `${plusWeeks(-1)}T11:30:00+01:00`,
      purpose: 'Recupero',
      repeat: { every: 'week', until: plusWeeks(2) },
    });
    expect(error(clash)).toEqual([409, 'overlaps']);
  });

  it('refuses a lab taken by a lesson of the timetable', async () => {
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: teachings[0].id,
        weekday: 2,
        slot: 1,
        validFrom: '2026-09-01',
        resourceId: lab,
      }),
    );
    expect(
      error(
        await s.otherTeacher.client.post(`/resources/${lab}/bookings`, {
          startsAt: `${plusWeeks(5)}T08:00:00+01:00`,
          endsAt: `${plusWeeks(5)}T09:00:00+01:00`,
          purpose: 'Esercitazione',
        }),
      ),
    ).toEqual([409, 'resource_in_timetable']);
  });

  it('shares a room between co-teachers of a class, never with another class', async () => {
    const thirdTeacher = await addMember(s, 'teacher', 'Prof. Neri');
    const otherClassPost = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: thirdTeacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.subjectId,
      }),
    );
    expect(
      error(
        await s.secretary.post('/timetable-entries', {
          teachingId: otherClassPost,
          weekday: 2,
          slot: 1,
          validFrom: '2026-09-01',
          resourceId: lab,
        }),
      ),
    ).toEqual([422, 'resource_double_booked']);
    const coTeaching = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: coTeaching,
        weekday: 2,
        slot: 1,
        validFrom: '2026-09-01',
        resourceId: lab,
      }),
    );
    // With a co-teaching entry first in the room, another class is still refused.
    expect(
      error(
        await s.secretary.post('/timetable-entries', {
          teachingId: otherClassPost,
          weekday: 2,
          slot: 1,
          validFrom: '2026-09-01',
          resourceId: lab,
        }),
      ),
    ).toEqual([422, 'resource_double_booked']);
  });

  it('keeps the bookings of a resource with approval pending until approved', async () => {
    hall = await created(
      s.secretary.post('/resources', { kind: 'room', name: 'Aula magna', needsApproval: true }),
    );
    const booking = await created(
      s.teacher.client.post(`/resources/${hall}/bookings`, {
        startsAt: `${plusWeeks(6)}T10:00:00+01:00`,
        endsAt: `${plusWeeks(6)}T12:00:00+01:00`,
        purpose: 'Assemblea di classe',
      }),
    );
    const [pending] = (await s.teacher.client.get(`/resources/${hall}/bookings`)).json();
    expect(pending).toMatchObject({ id: booking, status: 'pending' });
    expect(error(await s.teacher.client.post(`/resource-bookings/${booking}/approve`, {}))).toEqual(
      [403, 'role_required'],
    );
    await created(s.secretary.post(`/resource-bookings/${booking}/approve`, {}));
    const [approved] = (await s.teacher.client.get(`/resources/${hall}/bookings`)).json();
    expect(approved.status).toBe('approved');
  });

  it('lets a refused booking free the slot, and follows who the school says approves', async () => {
    const booking = await created(
      s.teacher.client.post(`/resources/${hall}/bookings`, {
        startsAt: `${plusWeeks(7)}T10:00:00+01:00`,
        endsAt: `${plusWeeks(7)}T12:00:00+01:00`,
        purpose: 'Incontro con l’autore',
      }),
    );
    const pending = (await s.secretary.get('/resource-bookings/pending')).json();
    expect(pending.map((b: { id: string }) => b.id)).toContain(booking);
    expect(
      error(
        await s.teacher.client.post(`/resource-bookings/${booking}/reject`, {
          reason: 'Non serve',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      s.secretary.post(`/resource-bookings/${booking}/reject`, { reason: 'Aula magna in uso' }),
    );
    expect(error(await s.secretary.post(`/resource-bookings/${booking}/approve`, {}))).toEqual([
      409,
      'booking_not_pending',
    ]);
    // Now only the presidenza approves.
    const rules = (await s.teacher.client.get('/school/booking-settings')).json();
    await created(
      principal.client.post('/school/booking-settings', { ...rules, approvers: 'presidenza' }),
    );
    const again = await created(
      s.teacher.client.post(`/resources/${hall}/bookings`, {
        startsAt: `${plusWeeks(7)}T10:00:00+01:00`,
        endsAt: `${plusWeeks(7)}T11:00:00+01:00`,
        purpose: 'Incontro con l’autore',
      }),
    );
    expect(error(await s.secretary.post(`/resource-bookings/${again}/approve`, {}))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post(`/resource-bookings/${again}/approve`, {}));
    await created(principal.client.post('/school/booking-settings', rules));
  });

  it('follows the school on weeks and on the timetable', async () => {
    const rules = (await s.teacher.client.get('/school/booking-settings')).json();
    await created(
      principal.client.post('/school/booking-settings', {
        ...rules,
        maxRepeatWeeks: 2,
        timetableBlocks: false,
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/resources/${lab}/bookings`, {
          startsAt: `${plusWeeks(8)}T12:00:00+01:00`,
          endsAt: `${plusWeeks(8)}T13:00:00+01:00`,
          purpose: 'Esercitazioni',
          repeat: { every: 'week', until: plusWeeks(10) },
        }),
      ),
    ).toEqual([400, 'too_many_repeats']);
    // The timetable no longer blocks: the lab is bookable during the lesson.
    await created(
      s.teacher.client.post(`/resources/${lab}/bookings`, {
        startsAt: `${plusWeeks(9)}T08:00:00+01:00`,
        endsAt: `${plusWeeks(9)}T09:00:00+01:00`,
        purpose: 'Esercitazione',
      }),
    );
    await created(principal.client.post('/school/booking-settings', rules));
  });

  it('turns approval on and off for the administration only', async () => {
    expect(
      error(await s.teacher.client.post(`/resources/${lab}/approval`, { needsApproval: true })),
    ).toEqual([403, 'role_required']);
    await created(s.secretary.post(`/resources/${lab}/approval`, { needsApproval: true }));
    const list = (await s.teacher.client.get('/resources')).json();
    expect(list.find((r: { id: string }) => r.id === lab)?.needsApproval).toBe(true);
  });

  it('times a lesson with the bells of its class’s campus, not of the room', async () => {
    const gym = await created(s.secretary.post('/resources', { kind: 'gym', name: 'Palestra' }));
    const campusId = await created(s.secretary.post('/campuses', { name: 'Sede di via Roma' }));
    const classId = await created(
      s.secretary.post('/classes', { schoolYearId: s.yearId, level: 2, section: 'E', campusId }),
    );
    await created(
      s.secretary.post('/slot-times', {
        slot: 3,
        startsAt: '09:00',
        endsAt: '10:00',
        validFrom: '2026-09-01',
      }),
    );
    await created(
      s.secretary.post('/slot-times', {
        slot: 3,
        startsAt: '11:00',
        endsAt: '12:00',
        validFrom: '2026-09-01',
        campusId,
      }),
    );
    const post = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.teacher.userId,
        classGroupId: classId,
        subjectId: s.subjectId,
      }),
    );
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: post,
        weekday: 4,
        slot: 3,
        validFrom: '2026-09-01',
        resourceId: gym,
      }),
    );
    const thursday = new Date(Date.parse(plusWeeks(5)) + 2 * 86_400_000).toISOString().slice(0, 10);
    expect(
      error(
        await s.otherTeacher.client.post(`/resources/${gym}/bookings`, {
          startsAt: `${thursday}T11:00:00+01:00`,
          endsAt: `${thursday}T12:00:00+01:00`,
          purpose: 'Torneo',
        }),
      ),
    ).toEqual([409, 'resource_in_timetable']);
    // The school-wide third hour is free in the gym: that class has its lesson later.
    await created(
      s.otherTeacher.client.post(`/resources/${gym}/bookings`, {
        startsAt: `${thursday}T09:00:00+01:00`,
        endsAt: `${thursday}T10:00:00+01:00`,
        purpose: 'Torneo',
      }),
    );
  });
});
