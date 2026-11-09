import { auditLog, meetingBookings, meetingSlots, notificationOutbox } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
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

/**
 * Meetings and report cards between paper and register (HYB-10): the teacher or the office book a
 * meeting for a guardian (a request on the diary or by phone), the day's list is printed with a
 * signature column and the teacher marks the meeting held; the family confirms the pagella in
 * the register, the office records it handed over and signed on paper, the class summary says
 * who is missing. The school chooses which forms it uses.
 */
describe.skipIf(!HAS_TEST_DATABASE)('meetings and report cards, paper or register (HYB-10)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let coordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const settings = (meetingBooking: string, reportCardReceipt: string) =>
    created(
      principal.client.post('/school/meeting-report-card-settings', {
        meetingBooking,
        reportCardReceipt,
      }),
    );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    coordinator = await addMember(s, 'class_coordinator', 'Prof. Gialli');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    ids.slot = await created(
      s.teacher.client.post('/meeting-slots', { startsAt: at('17:00'), durationMinutes: 10 }),
    );
    ids.slot2 = await created(
      s.teacher.client.post('/meeting-slots', { startsAt: at('17:10'), durationMinutes: 10 }),
    );
    ids.otherSlot = await created(
      coordinator.client.post('/meeting-slots', { startsAt: at('17:30'), durationMinutes: 10 }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  describe('meetings', () => {
    it('lets the teacher book in their own hours for a guardian, who is told', async () => {
      const slots = (await s.teacher.client.get(`/students/${s.studentId}/meeting-slots`)).json();
      expect(slots.map((x: { id: string }) => x.id)).toEqual([ids.slot, ids.slot2]);
      expect(slots[0]).toMatchObject({ bookInRegister: true, myBookingId: null });
      expect(
        error(
          await s.teacher.client.post('/meeting-bookings', {
            slotId: ids.otherSlot,
            studentId: s.studentId,
            guardianId: s.parent.userId,
          }),
        ),
      ).toEqual([403, 'not_your_slot']);
      expect(
        error(
          await s.teacher.client.post('/meeting-bookings', {
            slotId: ids.slot,
            studentId: s.studentId,
            guardianId: s.otherTeacher.userId,
          }),
        ),
      ).toEqual([422, 'not_a_guardian']);
      ids.booking = await created(
        s.teacher.client.post('/meeting-bookings', {
          slotId: ids.slot,
          studentId: s.studentId,
          guardianId: s.parent.userId,
        }),
      );
      const [row] = await h.owner.db
        .select()
        .from(meetingBookings)
        .where(eq(meetingBookings.id, ids.booking));
      expect(row).toMatchObject({ guardianId: s.parent.userId, bookedBy: s.teacher.userId });
      const told = await h.owner.db
        .select()
        .from(notificationOutbox)
        .where(
          and(
            eq(notificationOutbox.targetId, ids.booking),
            eq(notificationOutbox.userId, s.parent.userId),
          ),
        );
      expect(told.length).toBeGreaterThan(0);
      const [audit] = await h.owner.db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.action, 'meeting.book'), eq(auditLog.targetId, ids.booking)));
      expect(audit).toMatchObject({ actorId: s.teacher.userId });
      expect(audit?.details).toMatchObject({ onBehalfOf: s.parent.userId });
    });

    it('lets the office book in any hour, and the guardian cancel it with a reason', async () => {
      ids.booking2 = await created(
        s.secretary.post('/meeting-bookings', {
          slotId: ids.otherSlot,
          studentId: s.studentId,
          guardianId: s.parent.userId,
        }),
      );
      await created(
        s.parent.client.post(`/meeting-bookings/${ids.booking2}/cancel`, {
          reason: 'Non posso venire',
        }),
      );
    });

    it('prints the day: the teacher sees their own, the office everyone', async () => {
      const mine = (await s.teacher.client.get(`/meeting-bookings?date=${DAY}`)).json();
      expect(mine.channel).toBe('both');
      expect(mine.meetings).toEqual([
        expect.objectContaining({
          bookingId: ids.booking,
          guardianName: 'Mamma Verdi',
          bookedByName: 'Prof. Rossi',
          heldAt: null,
        }),
      ]);
      const all = (await s.secretary.get(`/meeting-bookings?date=${DAY}`)).json();
      expect(all.meetings.map((m: { bookingId: string }) => m.bookingId)).toEqual([ids.booking]);
      expect(error(await s.parent.client.get(`/meeting-bookings?date=${DAY}`))).toEqual([
        403,
        'role_required',
      ]);
    });

    it('follows the school: only paper, only the register', async () => {
      await settings('paper', 'both');
      expect(
        error(
          await s.parent.client.post('/meeting-bookings', {
            slotId: ids.slot2,
            studentId: s.studentId,
          }),
        ),
      ).toEqual([422, 'register_booking_not_used']);
      const slots = (await s.parent.client.get(`/students/${s.studentId}/meeting-slots`)).json();
      expect(slots[0].bookInRegister).toBe(false);
      await settings('register', 'both');
      expect(
        error(
          await s.teacher.client.post('/meeting-bookings', {
            slotId: ids.slot2,
            studentId: s.studentId,
            guardianId: s.parent.userId,
          }),
        ),
      ).toEqual([422, 'on_behalf_booking_not_used']);
      await created(
        s.parent.client.post('/meeting-bookings', { slotId: ids.slot2, studentId: s.studentId }),
      );
      await settings('both', 'both');
    });

    it('lets the teacher mark a meeting held once, from its time on', async () => {
      expect(
        error(await s.teacher.client.post(`/meeting-bookings/${ids.booking}/held`, {})),
      ).toEqual([422, 'meeting_not_started']);
      // A meeting that already took place (written directly: the API refuses past slots).
      const slotId = newId('meetingSlot');
      await h.owner.db.insert(meetingSlots).values({
        id: slotId,
        schoolId: s.schoolId,
        teacherId: s.teacher.userId,
        startsAt: new Date(Date.now() - 3_600_000),
        durationMinutes: 10,
      });
      const bookingId = newId('meetingBooking');
      await h.owner.db.insert(meetingBookings).values({
        id: bookingId,
        schoolId: s.schoolId,
        slotId,
        studentId: s.studentId,
        guardianId: s.parent.userId,
      });
      expect(
        error(await coordinator.client.post(`/meeting-bookings/${bookingId}/held`, {})),
      ).toEqual([403, 'not_your_slot']);
      await created(s.teacher.client.post(`/meeting-bookings/${bookingId}/held`, {}));
      expect(error(await s.teacher.client.post(`/meeting-bookings/${bookingId}/held`, {}))).toEqual(
        [422, 'already_held'],
      );
    });
  });

  describe('report cards', () => {
    beforeAll(async () => {
      const period = await created(
        s.secretary.post(`/school-years/${s.yearId}/periods`, {
          kind: 'other',
          ordinal: 1,
          name: 'Anno',
          startsOn: '2026-09-14',
          endsOn: '2027-06-10',
        }),
      );
      ids.scrutiny = await created(
        coordinator.client.post('/scrutinies', { periodId: period, classGroupId: s.classId }),
      );
      for (const [client, subjectId] of [
        [s.teacher.client, s.subjectId],
        [coordinator.client, s.otherSubjectId],
      ] as const)
        await created(
          client.post(`/scrutinies/${ids.scrutiny}/grades`, {
            studentId: s.studentId,
            subjectId,
            grade: 7,
          }),
        );
      await created(
        coordinator.client.post(`/scrutinies/${ids.scrutiny}/behaviour`, {
          studentId: s.studentId,
          grade: 8,
        }),
      );
      await created(
        coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
          studentId: s.studentId,
          outcome: 'admitted',
        }),
      );
    });

    const pagella = () => `/scrutinies/${ids.scrutiny}/report-cards/${s.studentId}`;

    it('refuses both while the scrutinio is open', async () => {
      expect(error(await s.parent.client.post(`${pagella()}/acknowledgement`, {}))).toEqual([
        422,
        'scrutiny_open',
      ]);
      expect(
        error(
          await s.secretary.post(`${pagella()}/paper-receipt`, {
            guardianId: s.parent.userId,
            signedOn: todayInItaly(),
          }),
        ),
      ).toEqual([422, 'scrutiny_open']);
      await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}));
    });

    it('shows the class summary: who is missing', async () => {
      const summary = (
        await coordinator.client.get(`/scrutinies/${ids.scrutiny}/report-card-receipts`)
      ).json();
      expect(summary).toMatchObject({
        channel: 'both',
        summary: { total: 1, inRegister: 0, onPaper: 0, missing: 1 },
      });
      expect(
        error(await s.parent.client.get(`/scrutinies/${ids.scrutiny}/report-card-receipts`)),
      ).toEqual([403, 'not_your_class']);
    });

    it('records the pagella handed over on paper, cancelled with a reason', async () => {
      expect(
        error(
          await s.teacher.client.post(`${pagella()}/paper-receipt`, {
            guardianId: s.parent.userId,
            signedOn: todayInItaly(),
          }),
        ),
      ).toEqual([403, 'role_required']);
      expect(
        error(
          await s.secretary.post(`${pagella()}/paper-receipt`, {
            guardianId: s.parent.userId,
            signedOn: addDays(todayInItaly(), 1),
          }),
        ),
      ).toEqual([422, 'signed_on_in_future']);
      ids.paper = await created(
        s.secretary.post(`${pagella()}/paper-receipt`, {
          guardianId: s.parent.userId,
          signedOn: todayInItaly(),
        }),
      );
      expect(
        error(
          await s.secretary.post(`${pagella()}/paper-receipt`, {
            guardianId: s.parent.userId,
            signedOn: todayInItaly(),
          }),
        ),
      ).toEqual([422, 'already_marked']);
      const onPaper = (
        await s.secretary.get(`/scrutinies/${ids.scrutiny}/report-card-receipts`)
      ).json();
      expect(onPaper.summary).toMatchObject({ onPaper: 1, missing: 0 });
      expect(onPaper.students[0].paper).toMatchObject({
        id: ids.paper,
        guardianName: 'Mamma Verdi',
        signedOn: todayInItaly(),
      });
      // The scan of the signed sheet, for the office only.
      const query = `ownerKind=report_card_receipt&ownerId=${ids.paper}&filename=pagella.pdf`;
      const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
      expect(error(await s.teacher.client.postBytes(`/attachments?${query}`, pdf))).toEqual([
        403,
        'attachment_access_denied',
      ]);
      expect((await s.secretary.postBytes(`/attachments?${query}`, pdf)).statusCode).toBe(201);
      await created(
        s.secretary.post(`${pagella()}/paper-receipt/cancel`, {
          reason: 'Firma di un altro alunno',
        }),
      );
      const after = (
        await s.secretary.get(`/scrutinies/${ids.scrutiny}/report-card-receipts`)
      ).json();
      expect(after.summary).toMatchObject({ onPaper: 0, missing: 1 });
    });

    it('lets the family confirm in the register, once', async () => {
      const cards = (await s.parent.client.get(`/students/${s.studentId}/report-cards`)).json();
      expect(cards[0].receipt).toMatchObject({
        mayAcknowledge: true,
        acknowledgedByMe: false,
        progress: { where: null, askInRegister: true },
      });
      await created(s.parent.client.post(`${pagella()}/acknowledgement`, {}));
      expect(error(await s.parent.client.post(`${pagella()}/acknowledgement`, {}))).toEqual([
        422,
        'already_acknowledged',
      ]);
      expect(error(await s.teacher.client.post(`${pagella()}/acknowledgement`, {}))).toEqual([
        403,
        'family_required',
      ]);
      const again = (await s.parent.client.get(`/students/${s.studentId}/report-cards`)).json();
      expect(again[0].receipt).toMatchObject({
        mayAcknowledge: false,
        acknowledgedByMe: true,
        progress: { where: 'register' },
      });
      const summary = (
        await s.secretary.get(`/scrutinies/${ids.scrutiny}/report-card-receipts`)
      ).json();
      expect(summary.students[0].acknowledgement).toMatchObject({ byName: 'Mamma Verdi' });
      expect(summary.summary).toMatchObject({ inRegister: 1, missing: 0 });
    });

    it('follows the school: with the register only, paper is not recorded', async () => {
      await settings('both', 'register');
      expect(
        error(
          await s.secretary.post(`${pagella()}/paper-receipt`, {
            guardianId: s.parent.userId,
            signedOn: todayInItaly(),
          }),
        ),
      ).toEqual([422, 'paper_not_used']);
      await settings('both', 'paper');
      const cards = (await s.parent.client.get(`/students/${s.studentId}/report-cards`)).json();
      // Done in the register stays done, even when the school now takes only paper.
      expect(cards[0].receipt.progress.where).toBe('register');
      await settings('both', 'both');
    });
  });
});
