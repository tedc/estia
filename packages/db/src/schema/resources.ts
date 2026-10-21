import { sql } from 'drizzle-orm';
import { check, index, pgTable, smallint, text, timestamp } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { resourceKindEnum } from './enums';
import { campuses, classGroups } from './structure';
import { users } from './users';

/** A room or a resource people book: a laboratory, the gym, a set of devices. */
export const resources = pgTable(
  'resources',
  {
    ...tenantColumns(),
    kind: resourceKindEnum('kind').notNull(),
    name: text('name').notNull(),
    campusId: text('campus_id'),
    capacity: smallint('capacity'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('resources', t),
    check('resources_name_check', sql`btrim(${t.name}) <> ''`),
    check('resources_capacity_check', sql`${t.capacity} is null or ${t.capacity} > 0`),
    sameSchool('resources_campus_fk', { schoolId: t.schoolId, column: t.campusId }, campuses),
  ],
);

/**
 * A booking of a resource for an interval [starts_at, ends_at). Two standing bookings of the
 * same resource never overlap: an exclusion constraint in the migration refuses it.
 */
export const resourceBookings = pgTable(
  'resource_bookings',
  {
    ...tenantColumns(),
    resourceId: text('resource_id').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    purpose: text('purpose').notNull(),
    classGroupId: text('class_group_id'),
    bookedBy: text('booked_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('resource_bookings', t),
    index('resource_bookings_resource_idx').on(t.resourceId, t.startsAt),
    check('resource_bookings_interval_check', sql`${t.endsAt} > ${t.startsAt}`),
    check('resource_bookings_purpose_check', sql`btrim(${t.purpose}) <> ''`),
    sameSchool(
      'resource_bookings_resource_fk',
      { schoolId: t.schoolId, column: t.resourceId },
      resources,
    ),
    sameSchool(
      'resource_bookings_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);
