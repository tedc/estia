import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { users } from './users';

/**
 * A general meeting afternoon (colloqui generali, MEE-2): the presidenza or the office publish the
 * same blocks for every teacher of some classes. Its slots point at it, so the booking rule of the
 * afternoon (at most `blocks_per_teacher` blocks with a teacher for each child) applies to them
 * only. The number is the school's choice when the afternoon is published, kept as it was.
 */
export const meetingDays = pgTable(
  'meeting_days',
  {
    ...tenantColumns(),
    date: date('date').notNull(),
    // Local clock, HH:MM.
    fromTime: text('from_time').notNull(),
    toTime: text('to_time').notNull(),
    blockMinutes: smallint('block_minutes').notNull(),
    location: text('location').notNull().default(''),
    // The classes chosen; null = every class of the school year.
    classGroupIds: text('class_group_ids').array(),
    blocksPerTeacher: smallint('blocks_per_teacher').notNull().default(1),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('meeting_days', t),
    index('meeting_days_date_idx').on(t.schoolId, t.date),
    check('meeting_days_block_check', sql`${t.blockMinutes} between 5 and 60`),
    check('meeting_days_blocks_per_teacher_check', sql`${t.blocksPerTeacher} between 1 and 10`),
    check('meeting_days_times_check', sql`${t.fromTime} < ${t.toTime}`),
  ],
);

/** A time a teacher offers for parent-teacher meetings (colloqui), with how many may book it. */
export const meetingSlots = pgTable(
  'meeting_slots',
  {
    ...tenantColumns(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    durationMinutes: smallint('duration_minutes').notNull(),
    capacity: smallint('capacity').notNull().default(1),
    // Room or "online": free text, shown to families.
    location: text('location').notNull().default(''),
    // The general meeting afternoon the slot belongs to; null = an ordinary reception hour.
    meetingDayId: text('meeting_day_id'),
    // The video link of an online meeting (MEE-3), https only: shown to the teacher and to the
    // families that booked, never to the others.
    onlineUrl: text('online_url'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('meeting_slots', t),
    index('meeting_slots_day_idx').on(t.meetingDayId),
    sameSchool(
      'meeting_slots_day_fk',
      { schoolId: t.schoolId, column: t.meetingDayId },
      meetingDays,
    ),
    index('meeting_slots_teacher_time_idx').on(t.teacherId, t.startsAt),
    check('meeting_slots_duration_check', sql`${t.durationMinutes} between 5 and 240`),
    check('meeting_slots_capacity_check', sql`${t.capacity} > 0`),
    check(
      'meeting_slots_online_url_check',
      sql`${t.onlineUrl} is null or (${t.onlineUrl} ~ '^https://[^/@[:space:]]+' and length(${t.onlineUrl}) <= 500)`,
    ),
  ],
);

/**
 * A guardian's booking of a slot for one of their children; cancelled, never deleted. The guardian
 * books in the register, or the teacher or the office book for them (HYB-10: a request on the
 * diary or by phone), `booked_by`; the teacher marks it held once (`held_at`, `held_by`).
 */
export const meetingBookings = pgTable(
  'meeting_bookings',
  {
    ...tenantColumns(),
    slotId: text('slot_id').notNull(),
    studentId: text('student_id').notNull(),
    guardianId: text('guardian_id')
      .notNull()
      .references(() => users.id),
    // Who booked for the guardian (the teacher, the office); null = the guardian themselves.
    bookedBy: text('booked_by').references(() => users.id),
    // «Colloquio avvenuto»: written once by the teacher, never changed (column grants).
    heldAt: timestamp('held_at', { withTimezone: true }),
    heldBy: text('held_by').references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('meeting_bookings', t),
    check('meeting_bookings_held_check', sql`(${t.heldAt} is null) = (${t.heldBy} is null)`),
    // No double booking: one standing booking per student and slot.
    uniqueIndex('meeting_bookings_standing_unique')
      .on(t.slotId, t.studentId)
      .where(sql`${t.cancelledAt} is null`),
    index('meeting_bookings_guardian_idx').on(t.guardianId),
    sameSchool(
      'meeting_bookings_slot_fk',
      { schoolId: t.schoolId, column: t.slotId },
      meetingSlots,
    ),
    sameSchool(
      'meeting_bookings_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
