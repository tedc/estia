import { createDatabase, type DatabaseHandle, notificationOutbox } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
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
import { deliverPending, type OutgoingNotification } from '../worker/deliver';

const DAY = addDays(todayInItaly(), 7);
const at = (time: string) => `${DAY}T${time}:00+01:00`;
const LINK = 'https://videochiamate.example.test/stanza-colloqui-1234';

/**
 * An online meeting slot carries a video link (`onlineUrl`, https only), shown only to the family
 * that booked it and to the teacher; a booking queues a reminder for the family, sent the day
 * before (`scheduledFor` on the notification), cancelled with the booking.
 */
describe.skipIf(!HAS_TEST_DATABASE)('online meetings and reminders (MEE-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let otherParent: { userId: string; client: Client };
  let principal: { userId: string; client: Client };
  let app: DatabaseHandle;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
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
    await app?.close();
    await h?.close();
  });

  it('publishes an online slot with an https link only', async () => {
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

  it('shows the link only to the family that booked, and queues a reminder', async () => {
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

  it('drops the reminder when the booking is cancelled', async () => {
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

  it('shows the link to the teacher of the slot', async () => {
    const mine = (await s.teacher.client.get(`/me/meeting-slots?from=${DAY}&to=${DAY}`)).json();
    expect(mine.find((x: { id: string }) => x.id === ids.slot)).toMatchObject({ onlineUrl: LINK });
  });

  it('sends the reminder only when its moment has come', async () => {
    ids.booking2 = await created(
      s.parent.client.post('/meeting-bookings', { slotId: ids.slot, studentId: s.studentId }),
    );
    const sent: OutgoingNotification[] = [];
    const transport = { send: async (n: OutgoingNotification) => void sent.push(n) };
    const only = { onlySchools: [s.schoolId] };
    // The teacher's notice of the booking goes at once: only the family's reminder waits.
    const reminder = () =>
      sent.filter((n) => n.targetId === ids.booking2 && n.userId === s.parent.userId);
    await deliverPending(app.db, transport, only);
    expect(reminder()).toEqual([]);
    await deliverPending(app.db, transport, { ...only, now: new Date(at('16:59')) });
    expect(reminder()).toEqual([
      expect.objectContaining({ kind: 'meeting', userId: s.parent.userId }),
    ]);
    await created(
      s.parent.client.post(`/meeting-bookings/${ids.booking2}/cancel`, { reason: 'Impegno' }),
    );
  });

  it('queues no reminder when the school wants none', async () => {
    await created(
      principal.client.post('/school/meeting-reminder-settings', {
        daysBefore: null,
        time: '18:00',
      }),
    );
    const slot = await created(
      s.teacher.client.post('/meeting-slots', { startsAt: at('18:00'), durationMinutes: 10 }),
    );
    const booking = await created(
      s.parent.client.post('/meeting-bookings', { slotId: slot, studentId: s.studentId }),
    );
    const rows = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.targetId, booking),
          eq(notificationOutbox.userId, s.parent.userId),
        ),
      );
    expect(rows).toEqual([]);
    const slots = (await s.parent.client.get(`/students/${s.studentId}/meeting-slots`)).json();
    expect(slots.find((x: { id: string }) => x.id === slot)).toMatchObject({
      online: false,
      onlineUrl: null,
    });
  });
});
