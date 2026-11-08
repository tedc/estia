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
import { resourceBookings, resources } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('resource bookings', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('refuses overlapping bookings in the database, not touching or cancelled ones', async () => {
    const lab = {
      id: newId('resource'),
      schoolId: a.school.id,
      kind: 'lab' as const,
      name: 'Laboratorio di cucina',
      createdBy: a.teacher.id,
    };
    await run((tx) => tx.insert(resources).values(lab));
    const booking = (from: string, to: string) => ({
      id: newId('resourceBooking'),
      schoolId: a.school.id,
      resourceId: lab.id,
      startsAt: new Date(`2026-11-05T${from}:00Z`),
      endsAt: new Date(`2026-11-05T${to}:00Z`),
      purpose: 'Esercitazione',
      bookedBy: a.teacher.id,
    });
    const first = booking('08:00', '10:00');
    expect(await run((tx) => tx.insert(resourceBookings).values(first))).toBe('no error');
    expect(
      await run((tx) => tx.insert(resourceBookings).values(booking('09:00', '11:00'))),
    ).toMatch(/resource_bookings_no_overlap/);
    expect(await run((tx) => tx.insert(resourceBookings).values(booking('10:00', '11:00')))).toBe(
      'no error',
    );
    await run((tx) =>
      tx
        .update(resourceBookings)
        .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'spostata' })
        .where(eq(resourceBookings.id, first.id)),
    );
    expect(await run((tx) => tx.insert(resourceBookings).values(booking('08:30', '09:30')))).toBe(
      'no error',
    );
    expect(
      await run((tx) => tx.insert(resourceBookings).values(booking('12:00', '11:00'))),
    ).toMatch(/resource_bookings_interval_check/);
  });

  it('keeps a pending booking in the slot; only status and approval change, not the booking', async () => {
    const hall = {
      id: newId('resource'),
      schoolId: a.school.id,
      kind: 'room' as const,
      name: 'Aula magna',
      needsApproval: true,
      createdBy: a.teacher.id,
    };
    await run((tx) => tx.insert(resources).values(hall));
    const pending = {
      id: newId('resourceBooking'),
      schoolId: a.school.id,
      resourceId: hall.id,
      startsAt: new Date('2026-11-06T09:00:00Z'),
      endsAt: new Date('2026-11-06T11:00:00Z'),
      purpose: 'Assemblea',
      bookedBy: a.teacher.id,
      status: 'pending' as const,
    };
    expect(await run((tx) => tx.insert(resourceBookings).values(pending))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(resourceBookings).values({ ...pending, id: newId('resourceBooking') }),
      ),
    ).toMatch(/resource_bookings_no_overlap/);
    expect(
      await run((tx) =>
        tx
          .update(resourceBookings)
          .set({ status: 'approved', approvedBy: a.teacher.id, approvedAt: new Date() })
          .where(eq(resourceBookings.id, pending.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(resourceBookings)
          .set({ purpose: 'Altro' })
          .where(eq(resourceBookings.id, pending.id)),
      ),
    ).toMatch(/permission denied/);
  });
});
