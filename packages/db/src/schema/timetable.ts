import { sql } from 'drizzle-orm';
import { check, date, foreignKey, index, pgTable, smallint, text, time } from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { resources } from './resources';
import { campuses, classGroups, teachings } from './structure';

/**
 * One hour of the weekly timetable (orario): a teaching post in a weekday and slot, between two
 * dates. A change is a new entry, after ending the old one (`valid_to`): the history stays.
 * Co-teaching = two entries in the same hour. The teaching post must belong to the class
 * (composite key with `teachings`).
 */
export const timetableEntries = pgTable(
  'timetable_entries',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    teachingId: text('teaching_id').notNull(),
    // ISO weekday: 1 = Monday … 7 = Sunday.
    weekday: smallint('weekday').notNull(),
    slot: smallint('slot').notNull(),
    durationMinutes: smallint('duration_minutes').notNull().default(60),
    validFrom: date('valid_from').notNull(),
    validTo: date('valid_to'),
    // The room or laboratory where the hour is held: not bookable then (RES-1); null = the class.
    resourceId: text('resource_id'),
  },
  (t) => [
    tenantKey('timetable_entries', t),
    index('timetable_entries_resource_idx').on(t.resourceId),
    index('timetable_entries_class_idx').on(t.classGroupId),
    index('timetable_entries_teaching_idx').on(t.teachingId),
    check('timetable_entries_weekday_check', sql`${t.weekday} between 1 and 7`),
    check('timetable_entries_slot_check', sql`${t.slot} between 1 and 12`),
    check('timetable_entries_duration_check', sql`${t.durationMinutes} between 1 and 240`),
    check(
      'timetable_entries_dates_check',
      sql`${t.validTo} is null or ${t.validTo} >= ${t.validFrom}`,
    ),
    sameSchool(
      'timetable_entries_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'timetable_entries_resource_fk',
      { schoolId: t.schoolId, column: t.resourceId },
      resources,
    ),
    foreignKey({
      name: 'timetable_entries_teaching_fk',
      columns: [t.schoolId, t.teachingId, t.classGroupId],
      foreignColumns: [teachings.schoolId, teachings.id, teachings.classGroupId],
    }),
  ],
);

/**
 * The school's bell schedule (orario delle ore): when each slot starts and ends, between two
 * dates. Like the timetable it has a history: a change ends the old row and adds a new one.
 * With it, clock times of late entries and early exits give the missed minutes.
 */
export const slotTimes = pgTable(
  'slot_times',
  {
    ...tenantColumns(),
    slot: smallint('slot').notNull(),
    startsAt: time('starts_at').notNull(),
    endsAt: time('ends_at').notNull(),
    validFrom: date('valid_from').notNull(),
    validTo: date('valid_to'),
    // A plesso with its own bell times; null = the whole school (the default of every plesso).
    campusId: text('campus_id'),
  },
  (t) => [
    tenantKey('slot_times', t),
    sameSchool('slot_times_campus_fk', { schoolId: t.schoolId, column: t.campusId }, campuses),
    check('slot_times_slot_check', sql`${t.slot} between 1 and 12`),
    check('slot_times_order_check', sql`${t.endsAt} > ${t.startsAt}`),
    check('slot_times_dates_check', sql`${t.validTo} is null or ${t.validTo} >= ${t.validFrom}`),
  ],
);
