import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const day = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
const at = (time: string) => `${day}T${time}:00+01:00`;

/** Rooms and resources booked without overlaps, even when two teachers try at once. */
describe.skipIf(!HAS_TEST_DATABASE)('resource bookings, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let lab: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is created by the administration and booked by the staff', async () => {
    expect(
      error(
        await s.teacher.client.post('/resources', { kind: 'lab', name: 'Laboratorio di sala' }),
      ),
    ).toEqual([403, 'role_required']);
    lab = await created(
      s.secretary.post('/resources', { kind: 'lab', name: 'Laboratorio di sala', capacity: 24 }),
    );
    await created(
      s.teacher.client.post(`/resources/${lab}/bookings`, {
        startsAt: at('08:00'),
        endsAt: at('10:00'),
        purpose: 'Servizio di sala',
        classGroupId: s.classId,
      }),
    );
    expect(
      error(
        await s.parent.client.post(`/resources/${lab}/bookings`, {
          startsAt: at('11:00'),
          endsAt: at('12:00'),
          purpose: 'Riunione',
        }),
      ),
    ).toEqual([403, 'role_required']);
  });

  it('refuses overlaps, also concurrent ones, and frees the slot when cancelled', async () => {
    const book = (from: string, to: string, client = s.otherTeacher.client) =>
      client.post(`/resources/${lab}/bookings`, {
        startsAt: at(from),
        endsAt: at(to),
        purpose: 'Esercitazione',
      });
    expect(error(await book('09:00', '11:00'))).toEqual([409, 'overlaps']);
    const [first, second] = await Promise.all([
      book('11:00', '12:00'),
      book('11:30', '12:30', s.teacher.client),
    ]);
    expect([first.statusCode, second.statusCode].sort()).toEqual([201, 409]);
    expect((await book('10:00', '11:00')).statusCode).toBe(201);
    const list = (
      await s.teacher.client.get(
        `/resources/${lab}/bookings?from=${encodeURIComponent(at('00:00'))}&to=${encodeURIComponent(at('23:00'))}`,
      )
    ).json();
    expect(list).toHaveLength(3);
    expect(
      error(
        await s.otherTeacher.client.post(`/resource-bookings/${list[0].id}/cancel`, {
          reason: 'non serve',
        }),
      ),
    ).toEqual([403, 'not_your_booking']);
    await created(
      s.teacher.client.post(`/resource-bookings/${list[0].id}/cancel`, {
        reason: 'lezione spostata',
      }),
    );
    expect((await book('08:30', '09:30')).statusCode).toBe(201);
    expect(error(await book('13:00', '12:00'))).toEqual([400, 'ends_before_start']);
  });

  // TEST-1: who must be refused.
  it('does not show the bookings to a family', async () => {
    expect(
      error(
        await s.parent.client.get(
          `/resources/${lab}/bookings?from=${encodeURIComponent(at('00:00'))}&to=${encodeURIComponent(at('23:00'))}`,
        ),
      ),
    ).toEqual([403, 'role_required']);
  });
});
