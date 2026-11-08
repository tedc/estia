import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, smallint, text, timestamp } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { availabilityKindEnum, hourBankKindEnum, staffAbsenceKindEnum } from './enums';
import { substitutions } from './register';
import { users } from './users';

/**
 * A member of staff absent for some days, or some hours of one day. The kind is restricted to the
 * administration (it can reveal health). Cancelled, never deleted.
 */
export const staffAbsences = pgTable(
  'staff_absences',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    kind: staffAbsenceKindEnum('kind').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    fromSlot: smallint('from_slot'),
    toSlot: smallint('to_slot'),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_absences', t),
    index('staff_absences_user_idx').on(t.userId),
    check('staff_absences_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check(
      'staff_absences_slots_check',
      sql`(${t.fromSlot} is null and ${t.toSlot} is null) or (${t.fromSlot} is not null and ${t.toSlot} is not null and ${t.fromSlot} <= ${t.toSlot} and ${t.startsOn} = ${t.endsOn})`,
    ),
  ],
);

/**
 * A type of hour at disposal, named by the school (potenziamento, progetto, «D» del sostegno, …):
 * the cover dashboard proposes typed hours in the order of `position`. Changed in place (every
 * change is in audit_log); archived, never deleted, since old hours point at it.
 */
export const availabilityTypes = pgTable(
  'availability_types',
  {
    ...tenantColumns(),
    name: text('name').notNull(),
    position: smallint('position').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (t) => [
    tenantKey('availability_types', t),
    check('availability_types_name_check', sql`length(${t.name}) between 1 and 60`),
  ],
);

/** An «ora a disposizione»: a weekly hour the teacher is at school for cover. */
export const staffAvailability = pgTable(
  'staff_availability',
  {
    ...tenantColumns(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    weekday: smallint('weekday').notNull(),
    slot: smallint('slot').notNull(),
    validFrom: date('valid_from').notNull(),
    validTo: date('valid_to'),
    // The first fixed kinds (SUB-4, 7/11), only for old rows: superseded by `typeId`.
    kind: availabilityKindEnum('kind').notNull().default('disposal'),
    // What the hour is for, as the school names it; null = a plain hour at disposal.
    typeId: text('type_id'),
    // E.g. the project: «Bar didattico».
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_availability', t),
    sameSchool(
      'staff_availability_type_fk',
      { schoolId: t.schoolId, column: t.typeId },
      { schoolId: availabilityTypes.schoolId, id: availabilityTypes.id },
    ),
    check('staff_availability_weekday_check', sql`${t.weekday} between 1 and 7`),
    check('staff_availability_slot_check', sql`${t.slot} between 1 and 12`),
    check(
      'staff_availability_dates_check',
      sql`${t.validTo} is null or ${t.validTo} >= ${t.validFrom}`,
    ),
  ],
);

/**
 * A movement of a teacher's hour bank: minutes owed (a short permit), recovered (a substitution
 * done for it), or a correction (signed). An act.
 */
export const hourBankEntries = pgTable(
  'hour_bank_entries',
  {
    ...tenantColumns(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    date: date('date').notNull(),
    kind: hourBankKindEnum('kind').notNull(),
    minutes: smallint('minutes').notNull(),
    substitutionId: text('substitution_id'),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('hour_bank_entries', t),
    index('hour_bank_entries_teacher_idx').on(t.teacherId),
    check(
      'hour_bank_entries_minutes_check',
      sql`(${t.kind} = 'adjustment' and ${t.minutes} <> 0) or (${t.kind} <> 'adjustment' and ${t.minutes} > 0)`,
    ),
    sameSchool(
      'hour_bank_entries_substitution_fk',
      { schoolId: t.schoolId, column: t.substitutionId },
      substitutions,
    ),
  ],
);
