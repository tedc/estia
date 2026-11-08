import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, smallint, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { communications } from './communications';
import { classEventKindEnum } from './enums';
import { classGroups } from './structure';
import { users } from './users';

/**
 * An annotation of the class register for a day (or some hours of it): class assembly, strike,
 * field trip, evacuation drill, a communication read in class (linked, so its reading in class is
 * on record), something else. An act: cancelled once with a reason, never edited.
 */
export const classEvents = pgTable(
  'class_events',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    date: date('date').notNull(),
    kind: classEventKindEnum('kind').notNull(),
    // Both null: the whole day.
    fromSlot: smallint('from_slot'),
    toSlot: smallint('to_slot'),
    note: text('note'),
    communicationId: text('communication_id'),
    // A late entry or an early exit decided that morning (SUB-6): the communication that told the
    // families and the students of the class, with its read receipts.
    noticeId: text('notice_id'),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('class_events', t),
    index('class_events_class_date_idx').on(t.classGroupId, t.date),
    index('class_events_communication_idx').on(t.communicationId),
    check(
      'class_events_slots_check',
      // `is not null` matters: a CHECK that evaluates to NULL passes.
      sql`(${t.fromSlot} is null and ${t.toSlot} is null) or (${t.fromSlot} is not null and ${t.toSlot} is not null and ${t.fromSlot} between 1 and 12 and ${t.toSlot} between ${t.fromSlot} and 12)`,
    ),
    check(
      'class_events_communication_check',
      sql`(${t.kind} = 'communication_read') = (${t.communicationId} is not null)`,
    ),
    check(
      'class_events_note_check',
      sql`${t.kind} <> 'other' or (${t.note} is not null and btrim(${t.note}) <> '')`,
    ),
    sameSchool(
      'class_events_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'class_events_communication_fk',
      { schoolId: t.schoolId, column: t.communicationId },
      communications,
    ),
    sameSchool(
      'class_events_notice_fk',
      { schoolId: t.schoolId, column: t.noticeId },
      communications,
    ),
  ],
);
