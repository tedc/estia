import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, smallint, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { classEvents } from './class-events';
import { paperRecordColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { classGroups, subjects } from './structure';
import { users } from './users';

/**
 * «Firmata sul foglio» (HYB-11): the office or the vicepresidenza records in the register that a
 * teacher signed an hour of a class on the day's paper sheet (a day without network, a teacher
 * without a device). It is about an hour (class, day, slot, teacher, subject), not about a lesson
 * row: the hour may have no lesson in the register at all. It counts as signed for the dashboards
 * but is not the teacher's signature, which can still be given in the register (and wins). A
 * paper record (HYB-1): cancelled with a reason, never deleted; one standing per hour and teacher.
 */
export const lessonPaperSignatures = pgTable(
  'lesson_paper_signatures',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    date: date('date').notNull(),
    slot: smallint('slot').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    subjectId: text('subject_id').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('lesson_paper_signatures', t),
    index('lesson_paper_signatures_class_date_idx').on(t.classGroupId, t.date),
    uniqueIndex('lesson_paper_signatures_standing_unique')
      .on(t.schoolId, t.classGroupId, t.date, t.slot, t.teacherId)
      .where(sql`${t.cancelledAt} is null`),
    check('lesson_paper_signatures_slot_check', sql`${t.slot} between 1 and 12`),
    sameSchool(
      'lesson_paper_signatures_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'lesson_paper_signatures_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);

/**
 * The class's sheet of a day (HYB-11), only so that its signed paper can be attached scanned
 * (attachments of kind `class_day_sheet`). One per class and day, made on the first upload.
 */
export const classDaySheets = pgTable(
  'class_day_sheets',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    date: date('date').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('class_day_sheets', t),
    uniqueIndex('class_day_sheets_day_unique').on(t.schoolId, t.classGroupId, t.date),
    sameSchool(
      'class_day_sheets_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/**
 * The roll call at the assembly point of an evacuation (HYB-11): saved by the teacher from the
 * phone (`source` register) or by the office from the ticked sheet (`paper`, its scan attached as
 * `evacuation_roll_call`). Who was expected (`expected_count`), present, missing, and who was there
 * without being expected; linked to the class's evacuation drill of that day when there is one.
 * An act: cancelled with a reason, never deleted; one standing per class, day and hour. Student ids
 * are of the class (checked by the API against the enrolment of the day), kept as arrays.
 */
export const evacuationRollCalls = pgTable(
  'evacuation_roll_calls',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    date: date('date').notNull(),
    slot: smallint('slot').notNull(),
    // `HH:MM` of the evacuation list when it was for a clock time; null = the hour.
    listTime: text('list_time'),
    // `HH:MM` the roll call was made at the assembly point.
    calledAt: text('called_at').notNull(),
    source: text('source').notNull(),
    classEventId: text('class_event_id'),
    expectedCount: smallint('expected_count').notNull(),
    presentStudentIds: text('present_student_ids').array().notNull(),
    missingStudentIds: text('missing_student_ids').array().notNull(),
    extraStudentIds: text('extra_student_ids').array().notNull(),
    note: text('note'),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('evacuation_roll_calls', t),
    index('evacuation_roll_calls_class_date_idx').on(t.classGroupId, t.date),
    uniqueIndex('evacuation_roll_calls_standing_unique')
      .on(t.schoolId, t.classGroupId, t.date, t.slot)
      .where(sql`${t.cancelledAt} is null`),
    check('evacuation_roll_calls_slot_check', sql`${t.slot} between 1 and 12`),
    check('evacuation_roll_calls_source_check', sql`${t.source} in ('register', 'paper')`),
    sameSchool(
      'evacuation_roll_calls_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'evacuation_roll_calls_class_event_fk',
      { schoolId: t.schoolId, column: t.classEventId },
      classEvents,
    ),
  ],
);
