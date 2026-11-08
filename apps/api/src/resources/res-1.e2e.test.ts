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
});
