import { Injectable } from '@nestjs/common';
import type {
  BookableMeetingSlot,
  BookMeeting,
  CancelRequest,
  CreatedResponse,
  MeetingDay,
  MeetingDayResult,
  PublishMeetingDay,
  PublishMeetingSlot,
  PublishRecurringSlots,
  RecurringSlotsResult,
  TeacherMeetingSlot,
} from '@registro/contracts';
import {
  guardianships,
  meetingBookings,
  meetingDays,
  meetingSlots,
  schoolYears,
  students,
  subjects,
  type TenantTransaction,
  teachings,
  users,
} from '@registro/db';
import {
  type BookingRefusal,
  bookingDecision,
  DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER,
  dayStatus,
  italianInstant,
  meetingBlocks,
  meetingReminderAt,
  newId,
  overlaps,
  parseClock,
  recurringSlots,
} from '@registro/domain';
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { lessonCalendar } from '../calendar/school-calendar';
import {
  ADMIN_ROLES,
  classOfStudent,
  hasAnyRole,
  isAdmin,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardianMayAct } from '../common/guardians';
import { dropReminders, notify, remind } from '../common/notify';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { meetingDayBlocksOf, meetingReminderOf } from '../school-settings/criteria';

const TEACHER_ROLES = ['teacher', 'class_coordinator'] as const;
const BOOKING_REFUSALS: Record<BookingRefusal, string> = {
  slot_cancelled: 'Il docente ha annullato questo orario.',
  slot_in_past: 'L’orario è già passato.',
  already_booked: 'Hai già prenotato questo orario per questo studente.',
  slot_full: 'Orario al completo: scegline un altro.',
  booking_overlaps: 'Hai già un colloquio in quell’orario.',
  one_per_teacher:
    'Hai già prenotato con questo docente in questo pomeriggio di colloqui generali: scegli un altro docente.',
};

/** The calendar day of an instant in the school's time zone, for date-range filters. */
const dayOf = (column: typeof meetingSlots.startsAt) =>
  sql`(${column} at time zone 'Europe/Rome')::date`;

/**
 * Parent-teacher meetings: teachers publish slots, guardians book them for their own children
 * with the teachers of their class. Capacity holds in the database too (migration 0014).
 */
@Injectable()
export class MeetingsService {
  constructor(private readonly actions: SchoolActions) {}

  publishSlot(ctx: SchoolContext, input: PublishMeetingSlot): Promise<CreatedResponse> {
    requireAnyRole(ctx, TEACHER_ROLES);
    const id = newId('meetingSlot');
    const startsAt = new Date(input.startsAt);
    if (startsAt.getTime() <= Date.now())
      throw unprocessable('slot_in_past', 'L’orario deve essere nel futuro.');
    return this.actions.write(ctx, async (tx) => {
      const nearby = await tx
        .select({ startsAt: meetingSlots.startsAt, durationMinutes: meetingSlots.durationMinutes })
        .from(meetingSlots)
        .where(
          and(
            eq(meetingSlots.teacherId, ctx.userId),
            isNull(meetingSlots.cancelledAt),
            gte(meetingSlots.startsAt, new Date(startsAt.getTime() - 86_400_000)),
            lte(meetingSlots.startsAt, new Date(startsAt.getTime() + 86_400_000)),
          ),
        );
      if (
        nearby.some((slot) => overlaps(slot, { startsAt, durationMinutes: input.durationMinutes }))
      )
        throw unprocessable('slot_overlaps', 'Hai già un orario di ricevimento che si sovrappone.');
      await tx.insert(meetingSlots).values({
        id,
        schoolId: ctx.schoolId,
        teacherId: ctx.userId,
        startsAt,
        durationMinutes: input.durationMinutes,
        capacity: input.capacity,
        location: input.location,
        onlineUrl: input.onlineUrl ?? null,
      });
      return {
        result: { id },
        record: {
          action: 'meeting_slot.publish',
          targetId: id,
          details: { startsAt: input.startsAt, online: !!input.onlineUrl },
        },
      };
    });
  }

  /**
   * A weekly reception hour cut into blocks until a date. Days the school is closed (calendar
   * of the school year: holidays and closures of the whole school) and past days are skipped,
   * blocks that overlap a slot already published are left out; all the rest in one act.
   */
  publishRecurring(
    ctx: SchoolContext,
    input: PublishRecurringSlots,
  ): Promise<RecurringSlotsResult> {
    requireAnyRole(ctx, TEACHER_ROLES);
    if ((Date.parse(input.until) - Date.parse(input.startsOn)) / 86_400_000 > 200)
      throw unprocessable('range_too_long', 'Al massimo 200 giorni alla volta.');
    const today = todayInItaly();
    return this.actions.write(ctx, async (tx) => {
      const years = await tx
        .select()
        .from(schoolYears)
        .where(
          and(lte(schoolYears.startsOn, input.until), gte(schoolYears.endsOn, input.startsOn)),
        );
      const calendars = await Promise.all(
        years.map(async (y) => ({ year: y, calendar: await lessonCalendar(tx, y.id) })),
      );
      const skippedDays: string[] = [];
      const isOpen = (date: string) => {
        const c = calendars.find((x) => x.year.startsOn <= date && date <= x.year.endsOn);
        const open = date > today && !!c?.calendar && dayStatus(c.calendar, date).lessonDay;
        if (!open) skippedDays.push(date);
        return open;
      };
      const blocks = recurringSlots(
        {
          weekday: input.weekday,
          from: parseClock(input.from) as number,
          to: parseClock(input.to) as number,
          blockMinutes: input.blockMinutes,
          startsOn: input.startsOn,
          until: input.until,
        },
        isOpen,
      );
      const existing = await tx
        .select({ startsAt: meetingSlots.startsAt, durationMinutes: meetingSlots.durationMinutes })
        .from(meetingSlots)
        .where(and(eq(meetingSlots.teacherId, ctx.userId), isNull(meetingSlots.cancelledAt)));
      const ids: string[] = [];
      let overlapping = 0;
      for (const b of blocks) {
        const startsAt = new Date(italianInstant(b.date, b.start));
        if (
          existing.some((slot) => overlaps(slot, { startsAt, durationMinutes: input.blockMinutes }))
        ) {
          overlapping++;
          continue;
        }
        const id = newId('meetingSlot');
        await tx.insert(meetingSlots).values({
          id,
          schoolId: ctx.schoolId,
          teacherId: ctx.userId,
          startsAt,
          durationMinutes: input.blockMinutes,
          capacity: input.capacity,
          location: input.location,
          onlineUrl: input.onlineUrl ?? null,
        });
        ids.push(id);
      }
      return {
        result: { ids, skippedDays: [...new Set(skippedDays)], overlapping },
        record: {
          action: 'meeting_slot.publish_recurring',
          targetId: null,
          details: {
            ...input,
            onlineUrl: undefined,
            online: !!input.onlineUrl,
            created: ids.length,
          },
        },
      };
    });
  }

  /**
   * Colloqui generali: one afternoon with every teacher of the classes chosen (all the classes
   * of the year by default), the same blocks for each. The afternoon is a row of its own, so its
   * booking rule (`blocksPerTeacher`, the school's choice unless the presidenza gives another) applies to its blocks
   * only. The presidenza or the office organise it; blocks a teacher already has are left out.
   */
  publishMeetingDay(ctx: SchoolContext, input: PublishMeetingDay): Promise<MeetingDayResult> {
    requireAnyRole(ctx, ADMIN_ROLES);
    if (input.date <= todayInItaly())
      throw unprocessable('slot_in_past', 'Il pomeriggio dei colloqui deve essere nel futuro.');
    const dayId = newId('meetingDay');
    return this.actions.write(ctx, async (tx) => {
      const posts = await tx
        .select({ teacherId: teachings.teacherId })
        .from(teachings)
        .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
        .where(
          and(
            lte(schoolYears.startsOn, input.date),
            gte(schoolYears.endsOn, input.date),
            or(isNull(teachings.startsOn), lte(teachings.startsOn, input.date)),
            or(isNull(teachings.endsOn), gte(teachings.endsOn, input.date)),
            input.classGroupIds ? inArray(teachings.classGroupId, input.classGroupIds) : undefined,
          ),
        );
      const teacherIds = [...new Set(posts.map((p) => p.teacherId))];
      const existing = teacherIds.length
        ? await tx
            .select({
              teacherId: meetingSlots.teacherId,
              startsAt: meetingSlots.startsAt,
              durationMinutes: meetingSlots.durationMinutes,
            })
            .from(meetingSlots)
            .where(
              and(inArray(meetingSlots.teacherId, teacherIds), isNull(meetingSlots.cancelledAt)),
            )
        : [];
      // The number is the school's choice, which only the presidenza makes: the office publishes
      // with the school's number, the presidenza may give the afternoon another one.
      const schoolBlocks = await meetingDayBlocksOf(tx);
      if (input.blocksPerTeacher !== undefined && input.blocksPerTeacher !== schoolBlocks)
        requireAnyRole(ctx, PRESIDENZA_ROLES);
      const blocksPerTeacher = input.blocksPerTeacher ?? schoolBlocks;
      await tx.insert(meetingDays).values({
        id: dayId,
        schoolId: ctx.schoolId,
        date: input.date,
        fromTime: input.from,
        toTime: input.to,
        blockMinutes: input.blockMinutes,
        location: input.location,
        classGroupIds: input.classGroupIds ?? null,
        blocksPerTeacher,
        createdBy: ctx.userId,
      });
      const starts = meetingBlocks(
        parseClock(input.from) as number,
        parseClock(input.to) as number,
        input.blockMinutes,
      );
      const ids: string[] = [];
      let overlapping = 0;
      for (const teacherId of teacherIds)
        for (const start of starts) {
          const startsAt = new Date(italianInstant(input.date, start));
          const block = { startsAt, durationMinutes: input.blockMinutes };
          if (existing.some((e) => e.teacherId === teacherId && overlaps(e, block))) {
            overlapping++;
            continue;
          }
          const id = newId('meetingSlot');
          await tx.insert(meetingSlots).values({
            id,
            schoolId: ctx.schoolId,
            teacherId,
            startsAt,
            durationMinutes: input.blockMinutes,
            capacity: input.capacity,
            location: input.location,
            meetingDayId: dayId,
          });
          ids.push(id);
        }
      return {
        result: {
          id: dayId,
          ids,
          skippedDays: [],
          overlapping,
          teachers: teacherIds.length,
          slots: ids.length,
          blocksPerTeacher,
        },
        record: {
          action: 'meeting_day.publish',
          targetId: dayId,
          details: {
            date: input.date,
            teachers: teacherIds.length,
            slots: ids.length,
            blocksPerTeacher,
          },
        },
      };
    });
  }

  /** The general meeting afternoons between two dates, for the presidenza and the office. */
  meetingDays(ctx: SchoolContext, from: string, to: string): Promise<MeetingDay[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const days = await tx
        .select()
        .from(meetingDays)
        .where(and(gte(meetingDays.date, from), lte(meetingDays.date, to)))
        .orderBy(desc(meetingDays.date), asc(meetingDays.fromTime));
      if (days.length === 0) return [];
      const dayIds = days.map((d) => d.id);
      const slots = await tx
        .select({
          dayId: meetingSlots.meetingDayId,
          teachers: sql<number>`count(distinct ${meetingSlots.teacherId})::int`,
          slots: count(),
        })
        .from(meetingSlots)
        .where(and(inArray(meetingSlots.meetingDayId, dayIds), isNull(meetingSlots.cancelledAt)))
        .groupBy(meetingSlots.meetingDayId);
      const booked = await tx
        .select({ dayId: meetingSlots.meetingDayId, booked: count() })
        .from(meetingBookings)
        .innerJoin(meetingSlots, eq(meetingSlots.id, meetingBookings.slotId))
        .where(
          and(
            inArray(meetingSlots.meetingDayId, dayIds),
            isNull(meetingSlots.cancelledAt),
            isNull(meetingBookings.cancelledAt),
          ),
        )
        .groupBy(meetingSlots.meetingDayId);
      return days.map((d) => {
        const own = slots.find((x) => x.dayId === d.id);
        return {
          id: d.id,
          date: d.date,
          from: d.fromTime,
          to: d.toTime,
          blockMinutes: d.blockMinutes,
          location: d.location,
          classGroupIds: d.classGroupIds,
          blocksPerTeacher: d.blocksPerTeacher,
          teachers: own?.teachers ?? 0,
          slots: own?.slots ?? 0,
          booked: booked.find((x) => x.dayId === d.id)?.booked ?? 0,
        };
      });
    });
  }

  /** The teacher's own slots between two dates, with who booked them. */
  mySlots(ctx: SchoolContext, from: string, to: string): Promise<TeacherMeetingSlot[]> {
    requireAnyRole(ctx, TEACHER_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const slots = await tx
        .select()
        .from(meetingSlots)
        .where(
          and(
            eq(meetingSlots.teacherId, ctx.userId),
            sql`${dayOf(meetingSlots.startsAt)} between ${from} and ${to}`,
          ),
        )
        .orderBy(asc(meetingSlots.startsAt));
      const bookings = await this.bookingsOf(
        tx,
        slots.map((s) => s.id),
      );
      return slots.map((slot) => ({
        id: slot.id,
        startsAt: slot.startsAt.toISOString(),
        durationMinutes: slot.durationMinutes,
        capacity: slot.capacity,
        location: slot.location,
        onlineUrl: slot.onlineUrl,
        cancellation: cancellationOf(slot),
        bookings: bookings.filter((b) => b.slotId === slot.id),
      }));
    });
  }

  /** Future slots of the teachers of a student's class, for the student's guardians. */
  bookable(
    ctx: SchoolContext,
    studentId: string,
    from: string,
    to: string,
  ): Promise<BookableMeetingSlot[]> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, studentId, today);
      if (relation !== 'guardian' && relation !== 'admin')
        throw forbidden('guardian_required', 'I colloqui li prenota un genitore o tutore.');
      const classGroupId = await classOfStudent(tx, studentId, today);
      if (!classGroupId) return [];
      const posts = await tx
        .select({ teacherId: teachings.teacherId, subject: subjects.name })
        .from(teachings)
        .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
        .where(
          and(
            eq(teachings.classGroupId, classGroupId),
            or(isNull(teachings.startsOn), lte(teachings.startsOn, today)),
            or(isNull(teachings.endsOn), gte(teachings.endsOn, today)),
          ),
        );
      const teacherIds = [...new Set(posts.map((p) => p.teacherId))];
      if (teacherIds.length === 0) return [];
      const slots = await tx
        .select({ slot: meetingSlots, teacherName: users.displayName })
        .from(meetingSlots)
        .innerJoin(users, eq(users.id, meetingSlots.teacherId))
        .where(
          and(
            inArray(meetingSlots.teacherId, teacherIds),
            isNull(meetingSlots.cancelledAt),
            gt(meetingSlots.startsAt, new Date()),
            sql`${dayOf(meetingSlots.startsAt)} between ${from} and ${to}`,
          ),
        )
        .orderBy(asc(meetingSlots.startsAt));
      const standing = slots.length
        ? await tx
            .select({
              id: meetingBookings.id,
              slotId: meetingBookings.slotId,
              studentId: meetingBookings.studentId,
              guardianId: meetingBookings.guardianId,
            })
            .from(meetingBookings)
            .where(
              and(
                inArray(
                  meetingBookings.slotId,
                  slots.map((s) => s.slot.id),
                ),
                isNull(meetingBookings.cancelledAt),
              ),
            )
        : [];
      return slots.map(({ slot, teacherName }) => {
        const own = standing.filter((b) => b.slotId === slot.id);
        const myBookingId =
          own.find((b) => b.studentId === studentId && b.guardianId === ctx.userId)?.id ?? null;
        return {
          id: slot.id,
          teacherId: slot.teacherId,
          teacherName,
          subjectNames: [
            ...new Set(posts.filter((p) => p.teacherId === slot.teacherId).map((p) => p.subject)),
          ],
          startsAt: slot.startsAt.toISOString(),
          durationMinutes: slot.durationMinutes,
          location: slot.location,
          online: slot.onlineUrl !== null,
          // The link only to the family that booked: the others see that it is online.
          onlineUrl: myBookingId ? slot.onlineUrl : null,
          capacity: slot.capacity,
          booked: own.length,
          myBookingId,
          meetingDayId: slot.meetingDayId,
        };
      });
    });
  }

  book(ctx: SchoolContext, input: BookMeeting): Promise<CreatedResponse> {
    requireAnyRole(ctx, ['guardian']);
    const id = newId('meetingBooking');
    return this.actions.write(ctx, async (tx) => {
      if (!(await guardianMayAct(tx, ctx.userId, input.studentId, 'meetings', todayInItaly())))
        throw forbidden('not_your_student', 'Non puoi prenotare per questo studente.');
      // Locked: concurrent bookings of the same slot are counted one after the other.
      const [slot] = await tx
        .select()
        .from(meetingSlots)
        .where(eq(meetingSlots.id, input.slotId))
        .for('update');
      if (!slot) throw notFound('meeting_slot_not_found', 'Orario inesistente.');
      const day = todayInItaly(slot.startsAt);
      const classGroupId = await classOfStudent(tx, input.studentId, day);
      if (!classGroupId || !(await teachesClass(tx, slot.teacherId, classGroupId, day)))
        throw forbidden('not_your_teacher', 'Il docente non insegna nella classe dello studente.');

      const slotBookings = await tx
        .select({ studentId: meetingBookings.studentId })
        .from(meetingBookings)
        .where(and(eq(meetingBookings.slotId, slot.id), isNull(meetingBookings.cancelledAt)));
      const guardianBookings = await tx
        .select({ startsAt: meetingSlots.startsAt, durationMinutes: meetingSlots.durationMinutes })
        .from(meetingBookings)
        .innerJoin(meetingSlots, eq(meetingSlots.id, meetingBookings.slotId))
        .where(
          and(
            eq(meetingBookings.guardianId, ctx.userId),
            isNull(meetingBookings.cancelledAt),
            isNull(meetingSlots.cancelledAt),
          ),
        );
      const decision = bookingDecision({
        slot: { ...slot, cancelled: slot.cancelledAt !== null },
        bookedCount: slotBookings.length,
        studentAlreadyBooked: slotBookings.some((b) => b.studentId === input.studentId),
        guardianBookings,
        meetingDay: slot.meetingDayId
          ? await this.meetingDayBookings(tx, slot.meetingDayId, slot.teacherId, input.studentId)
          : undefined,
        now: new Date(),
      });
      if (!decision.ok) throw unprocessable(decision.reason, BOOKING_REFUSALS[decision.reason]);

      await tx.insert(meetingBookings).values({
        id,
        schoolId: ctx.schoolId,
        slotId: slot.id,
        studentId: input.studentId,
        guardianId: ctx.userId,
      });
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'meeting',
        targetId: id,
        studentId: input.studentId,
        userIds: [slot.teacherId],
      });
      // The family is reminded of the meeting, when the school wants it (MEE-3).
      const reminderAt = meetingReminderAt(slot.startsAt, await meetingReminderOf(tx), new Date());
      if (reminderAt)
        await remind(
          tx,
          ctx.schoolId,
          {
            kind: 'meeting',
            targetId: id,
            studentId: input.studentId,
            userIds: [ctx.userId],
          },
          reminderAt,
        );
      return {
        result: { id },
        record: { action: 'meeting.book', targetId: id, details: { slotId: slot.id } },
      };
    });
  }

  /** The guardian who booked, the teacher of the slot or the administration may cancel. */
  cancelBooking(
    ctx: SchoolContext,
    bookingId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ booking: meetingBookings, teacherId: meetingSlots.teacherId })
        .from(meetingBookings)
        .innerJoin(meetingSlots, eq(meetingSlots.id, meetingBookings.slotId))
        .where(eq(meetingBookings.id, bookingId));
      if (!row) throw notFound('meeting_booking_not_found', 'Prenotazione inesistente.');
      const mayCancel =
        isAdmin(ctx) ||
        (hasAnyRole(ctx, ['guardian']) && row.booking.guardianId === ctx.userId) ||
        (hasAnyRole(ctx, TEACHER_ROLES) && row.teacherId === ctx.userId);
      if (!mayCancel)
        throw forbidden('not_your_booking', 'Non puoi annullare questa prenotazione.');
      await tx
        .update(meetingBookings)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(meetingBookings.id, bookingId));
      await dropReminders(tx, 'meeting', [bookingId], 'booking_cancelled');
      return {
        result: { id: bookingId },
        record: { action: 'meeting.cancel', targetId: bookingId, details: input },
      };
    });
  }

  /** Cancelling a slot cancels its standing bookings in the same act, with the same reason. */
  cancelSlot(ctx: SchoolContext, slotId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [slot] = await tx.select().from(meetingSlots).where(eq(meetingSlots.id, slotId));
      if (!slot) throw notFound('meeting_slot_not_found', 'Orario inesistente.');
      if (!isAdmin(ctx) && slot.teacherId !== ctx.userId)
        throw forbidden(
          'not_your_slot',
          'Può annullare l’orario solo il suo docente o la presidenza.',
        );
      const standing = await tx
        .update(meetingBookings)
        .set(cancellationBy(ctx, input.reason))
        .where(and(eq(meetingBookings.slotId, slotId), isNull(meetingBookings.cancelledAt)))
        .returning({ id: meetingBookings.id });
      await dropReminders(
        tx,
        'meeting',
        standing.map((b) => b.id),
        'booking_cancelled',
      );
      await tx
        .update(meetingSlots)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(meetingSlots.id, slotId));
      return {
        result: { id: slotId },
        record: { action: 'meeting_slot.cancel', targetId: slotId, details: input },
      };
    });
  }

  /**
   * The rule of a general meeting afternoon for a booking: the child's standing bookings with
   * the teacher among the afternoon's blocks, by any guardian, and how many the afternoon allows.
   */
  private async meetingDayBookings(
    tx: TenantTransaction,
    meetingDayId: string,
    teacherId: string,
    studentId: string,
  ) {
    // Two bookings of the same child with the same teacher at once (two blocks, two guardians)
    // are counted one after the other.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`meeting_day:${meetingDayId}:${teacherId}:${studentId}`}))`,
    );
    const [day] = await tx
      .select({ blocksPerTeacher: meetingDays.blocksPerTeacher })
      .from(meetingDays)
      .where(eq(meetingDays.id, meetingDayId));
    const [row] = await tx
      .select({ n: count() })
      .from(meetingBookings)
      .innerJoin(meetingSlots, eq(meetingSlots.id, meetingBookings.slotId))
      .where(
        and(
          eq(meetingSlots.meetingDayId, meetingDayId),
          eq(meetingSlots.teacherId, teacherId),
          isNull(meetingSlots.cancelledAt),
          eq(meetingBookings.studentId, studentId),
          isNull(meetingBookings.cancelledAt),
        ),
      );
    return {
      sameTeacherBookings: row?.n ?? 0,
      blocksPerTeacher: day?.blocksPerTeacher ?? DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER,
    };
  }

  private async bookingsOf(tx: TenantTransaction, slotIds: string[]) {
    if (slotIds.length === 0) return [];
    const rows = await tx
      .select({
        booking: meetingBookings,
        givenName: students.givenName,
        familyName: students.familyName,
        guardianName: users.displayName,
      })
      .from(meetingBookings)
      .innerJoin(students, eq(students.id, meetingBookings.studentId))
      .innerJoin(users, eq(users.id, meetingBookings.guardianId))
      .where(inArray(meetingBookings.slotId, slotIds))
      .orderBy(asc(meetingBookings.createdAt));
    return rows.map((r) => ({
      id: r.booking.id,
      slotId: r.booking.slotId,
      studentId: r.booking.studentId,
      studentName: `${r.givenName} ${r.familyName}`,
      guardianId: r.booking.guardianId,
      guardianName: r.guardianName,
      cancellation: cancellationOf(r.booking),
    }));
  }
}
