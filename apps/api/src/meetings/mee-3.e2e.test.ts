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
const LINK = 'https://videochiamate.example.test/stanza-colloqui-1234';

// TASK MEE-3: togli lo skip e fallo passare
/**
 * An online meeting slot carries a video link (`onlineUrl`, https only), shown only to the family
 * that booked it and to the teacher; a booking queues a reminder for the family, sent the day
 * before (`scheduledFor` on the notification), cancelled with the booking.
 */
describe.skipIf(!HAS_TEST_DATABASE)('online meetings and reminders (MEE-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let otherParent: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    // A family of another student of the same class.
    ids.other = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-07-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.other,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    otherParent = await addMember(s, 'guardian', 'Papà Bruni');
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.other,
        userId: otherParent.userId,
        relationship: 'father',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('publishes an online slot with an https link only', async () => {
    expect(
      error(
        await s.teacher.client.post('/meeting-slots', {
          startsAt: at('17:00'),
          durationMinutes: 10,
          onlineUrl: 'http://insicuro.example.test/x',
        }),
      ),
    ).toEqual([400, 'validation_failed']);
    ids.slot = await created(
      s.teacher.client.post('/meeting-slots', {
        startsAt: at('17:00'),
        durationMinutes: 10,
        onlineUrl: LINK,
      }),
    );
  });

  it.skip('shows the link only to the family that booked, and queues a reminder', async () => {
    const before = (await s.parent.client.get(`/students/${s.studentId}/meeting-slots`)).json();
    expect(before.find((x: { id: string }) => x.id === ids.slot)).toMatchObject({
      online: true,
      onlineUrl: null,
    });
    ids.booking = await created(
      s.parent.client.post('/meeting-bookings', { slotId: ids.slot, studentId: s.studentId }),
    );
    const after = (await s.parent.client.get(`/students/${s.studentId}/meeting-slots`)).json();
    expect(after.find((x: { id: string }) => x.id === ids.slot).onlineUrl).toBe(LINK);
    const others = (await otherParent.client.get(`/students/${ids.other}/meeting-slots`)).json();
    expect(JSON.stringify(others)).not.toContain(LINK);
    const reminders = (await s.parent.client.get('/me/notifications'))
      .json()
      .filter((n: { kind: string; targetId: string }) => n.kind === 'meeting');
    expect(reminders).toEqual([
      expect.objectContaining({ targetId: ids.booking, scheduledFor: expect.any(String) }),
    ]);
  });

  it.skip('drops the reminder when the booking is cancelled', async () => {
    await created(
      s.parent.client.post(`/meeting-bookings/${ids.booking}/cancel`, { reason: 'Impegno' }),
    );
    const pending = (await s.parent.client.get('/me/notifications'))
      .json()
      .filter(
        (n: { kind: string; status: string }) => n.kind === 'meeting' && n.status === 'pending',
      );
    expect(pending).toEqual([]);
  });
});
