import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { meetingSlots, notificationOutbox, schools } from './schema';
import { withTenant } from './tenant';

/** MEE-3: the link of an online meeting, the school's reminder and the time a reminder is sent. */
describe.skipIf(!HAS_TEST_DATABASE)('online meetings and reminders', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const slotOf = (onlineUrl: string | null) => ({
    id: newId('meetingSlot'),
    schoolId: a.school.id,
    teacherId: a.teacher.id,
    startsAt: new Date('2030-01-10T16:00:00Z'),
    durationMinutes: 10,
    onlineUrl,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps only https links on a slot, and never changes them', async () => {
    const slot = slotOf('https://videochiamate.example.test/stanza-1');
    expect(await run((tx) => tx.insert(meetingSlots).values(slot))).toBe('no error');
    expect(
      await run((tx) => tx.insert(meetingSlots).values(slotOf('http://insicuro.example.test/x'))),
    ).toMatch(/meeting_slots_online_url_check/);
    expect(
      await run((tx) =>
        tx.update(meetingSlots).set({ onlineUrl: null }).where(eq(meetingSlots.id, slot.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('reminds the day before at 18:00 until the school chooses, and lets it choose', async () => {
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx
        .select({ days: schools.meetingReminderDays, time: schools.meetingReminderTime })
        .from(schools),
    );
    expect(row).toEqual({ days: 1, time: '18:00' });
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ meetingReminderDays: null, meetingReminderTime: '09:30' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ meetingReminderTime: '25:00' }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_meeting_reminder_check/);
  });

  it('queues a reminder for later, seen only by its own school', async () => {
    const id = newId('notification');
    expect(
      await run((tx) =>
        tx.insert(notificationOutbox).values({
          id,
          schoolId: a.school.id,
          userId: a.teacher.id,
          kind: 'meeting',
          channel: 'push',
          targetId: newId('meetingBooking'),
          mode: 'immediate',
          scheduledFor: new Date('2030-01-09T17:00:00Z'),
        }),
      ),
    ).toBe('no error');
    const theirs = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(notificationOutbox).where(eq(notificationOutbox.id, id)),
    );
    expect(theirs).toEqual([]);
    expect(
      await run((tx) =>
        tx
          .update(notificationOutbox)
          .set({ scheduledFor: null })
          .where(eq(notificationOutbox.id, id)),
      ),
    ).toMatch(/permission denied/);
  });
});
