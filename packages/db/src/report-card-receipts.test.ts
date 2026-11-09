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
import {
  meetingBookings,
  meetingSlots,
  periods,
  reportCardAcknowledgements,
  reportCardPaperReceipts,
  schools,
  scrutinies,
} from './schema';
import { withTenant } from './tenant';

/**
 * Meetings and report cards between paper and register (HYB-10): the confirmation of the pagella
 * in the register, the pagella handed on paper, the meeting booked for a guardian and held.
 */
describe.skipIf(!HAS_TEST_DATABASE)('meetings and report cards on paper or in the register', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  let ordinal = 0;
  const scrutinyOf = async (school: SeededSchool) => {
    const periodId = newId('period');
    ordinal += 1;
    await dbs.owner.insert(periods).values({
      id: periodId,
      schoolId: school.school.id,
      schoolYearId: school.year.id,
      kind: 'term',
      ordinal,
      name: `Periodo ${ordinal}`,
      startsOn: '2026-09-15',
      endsOn: '2026-12-22',
    });
    const id = newId('scrutiny');
    await dbs.owner.insert(scrutinies).values({
      id,
      schoolId: school.school.id,
      classGroupId: school.classGroup.id,
      periodId,
      isFinal: false,
      openedBy: school.teacher.id,
    });
    return id;
  };
  const receipt = (school: SeededSchool, scrutinyId: string) => ({
    id: newId('reportCardPaperReceipt'),
    schoolId: school.school.id,
    scrutinyId,
    studentId: school.student.id,
    guardianId: school.teacher.id,
    signedOn: '2026-12-23',
    recordedBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one confirmation per person, never changed nor deleted', async () => {
    const scrutinyId = await scrutinyOf(a);
    const ack = {
      id: newId('reportCardAcknowledgement'),
      schoolId: a.school.id,
      scrutinyId,
      studentId: a.student.id,
      acknowledgedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(reportCardAcknowledgements).values(ack))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(reportCardAcknowledgements)
          .values({ ...ack, id: newId('reportCardAcknowledgement') }),
      ),
    ).toMatch(/report_card_acknowledgements_person_unique/);
    expect(
      await run((tx) =>
        tx
          .update(reportCardAcknowledgements)
          .set({ acknowledgedBy: a.teacher.id })
          .where(eq(reportCardAcknowledgements.id, ack.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(reportCardAcknowledgements).where(eq(reportCardAcknowledgements.id, ack.id)),
      ),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(reportCardAcknowledgements),
    );
    expect(seen).toEqual([]);
  });

  it('keeps one standing paper receipt per pagella, cancelled and never deleted', async () => {
    const scrutinyId = await scrutinyOf(a);
    const first = receipt(a, scrutinyId);
    expect(await run((tx) => tx.insert(reportCardPaperReceipts).values(first))).toBe('no error');
    expect(
      await run((tx) => tx.insert(reportCardPaperReceipts).values(receipt(a, scrutinyId))),
    ).toMatch(/report_card_paper_receipts_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .update(reportCardPaperReceipts)
          .set({ signedOn: '2026-12-24' })
          .where(eq(reportCardPaperReceipts.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(reportCardPaperReceipts)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(reportCardPaperReceipts.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(reportCardPaperReceipts)
          .set({ cancelledAt: null })
          .where(eq(reportCardPaperReceipts.id, first.id)),
      ),
    ).not.toBe('no error');
    expect(
      await run((tx) =>
        tx.delete(reportCardPaperReceipts).where(eq(reportCardPaperReceipts.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.insert(reportCardPaperReceipts).values(receipt(a, scrutinyId))),
    ).toBe('no error');
  });

  it("refuses a receipt of another school's scrutinio", async () => {
    const other = await scrutinyOf(b);
    expect(await run((tx) => tx.insert(reportCardPaperReceipts).values(receipt(a, other)))).toMatch(
      /report_card_paper_receipts_scrutiny_fk/,
    );
  });

  it('marks a meeting held once, and nothing else of the booking', async () => {
    const slotId = newId('meetingSlot');
    await dbs.owner.insert(meetingSlots).values({
      id: slotId,
      schoolId: a.school.id,
      teacherId: a.teacher.id,
      startsAt: new Date('2026-11-10T15:00:00Z'),
      durationMinutes: 10,
    });
    const bookingId = newId('meetingBooking');
    expect(
      await run((tx) =>
        tx.insert(meetingBookings).values({
          id: bookingId,
          schoolId: a.school.id,
          slotId,
          studentId: a.student.id,
          guardianId: a.teacher.id,
          bookedBy: a.teacher.id,
        }),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(meetingBookings)
          .set({ heldAt: new Date() })
          .where(eq(meetingBookings.id, bookingId)),
      ),
    ).toMatch(/meeting_bookings_held_check/);
    expect(
      await run((tx) =>
        tx
          .update(meetingBookings)
          .set({ heldAt: new Date(), heldBy: a.teacher.id })
          .where(eq(meetingBookings.id, bookingId)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(meetingBookings).set({ bookedBy: null }).where(eq(meetingBookings.id, bookingId)),
      ),
    ).toMatch(/permission denied/);
  });

  it('lets the presidenza choose paper, register or both', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ meetingBookingChannel: 'paper', reportCardReceiptChannel: 'register' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
