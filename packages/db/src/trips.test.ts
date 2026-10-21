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
import { fieldTrips, tripParticipants } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('field trips', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const trip = (overrides: Partial<typeof fieldTrips.$inferInsert> = {}) => ({
    id: newId('fieldTrip'),
    schoolId: a.school.id,
    schoolYearId: a.year.id,
    kind: 'outing' as const,
    title: 'Uffizi',
    destination: 'Firenze',
    startsOn: '2026-11-05',
    endsOn: '2026-11-05',
    organiserId: a.teacher.id,
    ...overrides,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('takes hours only within one day and is approved once', async () => {
    expect(
      await run((tx) =>
        tx.insert(fieldTrips).values(trip({ endsOn: '2026-11-06', fromSlot: 1, toSlot: 3 })),
      ),
    ).toMatch(/field_trips_slots_check/);
    const valid = trip({ fromSlot: 2, toSlot: 4 });
    expect(await run((tx) => tx.insert(fieldTrips).values(valid))).toBe('no error');
    const approve = () =>
      run((tx) =>
        tx
          .update(fieldTrips)
          .set({ approvedAt: new Date(), approvedBy: a.teacher.id })
          .where(eq(fieldTrips.id, valid.id)),
      );
    expect(await approve()).toBe('no error');
    expect(await approve()).toMatch(/trip already approved/);
    expect(
      await run((tx) =>
        tx.update(fieldTrips).set({ title: 'Altro' }).where(eq(fieldTrips.id, valid.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it("keeps one standing participation and refuses another school's student", async () => {
    const own = trip();
    await run((tx) => tx.insert(fieldTrips).values(own));
    const participant = {
      id: newId('tripParticipant'),
      schoolId: a.school.id,
      tripId: own.id,
      studentId: a.student.id,
      addedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(tripParticipants).values(participant))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(tripParticipants).values({ ...participant, id: newId('tripParticipant') }),
      ),
    ).toMatch(/trip_participants_unique/);
    expect(
      await run((tx) =>
        tx
          .insert(tripParticipants)
          .values({ ...participant, id: newId('tripParticipant'), studentId: b.student.id }),
      ),
    ).toMatch(/foreign key/);
  });
});
