import { sql } from 'drizzle-orm';
import { check, index, pgTable, smallint, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { users } from './users';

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
    // The video link of an online meeting (MEE-3), https only: shown to the teacher and to the
    // families that booked, never to the others.
    onlineUrl: text('online_url'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('meeting_slots', t),
    index('meeting_slots_teacher_time_idx').on(t.teacherId, t.startsAt),
    check('meeting_slots_duration_check', sql`${t.durationMinutes} between 5 and 240`),
    check('meeting_slots_capacity_check', sql`${t.capacity} > 0`),
    check(
      'meeting_slots_online_url_check',
      sql`${t.onlineUrl} is null or (${t.onlineUrl} ~ '^https://[^/@[:space:]]+' and length(${t.onlineUrl}) <= 500)`,
    ),
  ],
);

/** A guardian's booking of a slot for one of their children; cancelled, never deleted. */
export const meetingBookings = pgTable(
  'meeting_bookings',
  {
    ...tenantColumns(),
    slotId: text('slot_id').notNull(),
    studentId: text('student_id').notNull(),
    guardianId: text('guardian_id')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('meeting_bookings', t),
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
