import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, smallint, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { outOfClassKindEnum } from './enums';
import { students } from './people';
import { users } from './users';

/**
 * A student out of the classroom for a school activity in some hours of a day (PCTO, orientation,
 * help desk…): present for the register and for the validity of the year, shown in the hour's
 * roll call, left out of the evacuation list of the room. An act: cancelled, never edited.
 */
export const outOfClassActivities = pgTable(
  'out_of_class_activities',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    date: date('date').notNull(),
    fromSlot: smallint('from_slot').notNull(),
    toSlot: smallint('to_slot').notNull(),
    kind: outOfClassKindEnum('kind').notNull(),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('out_of_class_activities', t),
    index('out_of_class_activities_student_date_idx').on(t.studentId, t.date),
    check(
      'out_of_class_activities_slots_check',
      sql`${t.fromSlot} between 1 and 12 and ${t.toSlot} between ${t.fromSlot} and 12`,
    ),
    check(
      'out_of_class_activities_note_check',
      sql`${t.kind} <> 'other' or (${t.note} is not null and btrim(${t.note}) <> '')`,
    ),
    sameSchool(
      'out_of_class_activities_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
