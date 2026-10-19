import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { attendanceKindEnum, gradeKindEnum, noteKindEnum } from './enums';
import { students } from './people';
import { classGroups, studyGroups, subjects } from './structure';
import { users } from './users';

/** An hour of lesson: what was taught, and the homework. Signed by one or more teachers. */
export const lessons = pgTable(
  'lessons',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    studyGroupId: text('study_group_id'),
    subjectId: text('subject_id').notNull(),
    date: date('date').notNull(),
    // Hour of the school day (1 = first hour).
    slot: smallint('slot').notNull(),
    durationMinutes: smallint('duration_minutes').notNull().default(60),
    topic: text('topic').notNull().default(''),
    homework: text('homework'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('lessons', t),
    index('lessons_class_date_idx').on(t.classGroupId, t.date),
    check('lessons_duration_check', sql`${t.durationMinutes} > 0`),
    sameSchool(
      'lessons_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'lessons_study_group_fk',
      { schoolId: t.schoolId, column: t.studyGroupId },
      studyGroups,
    ),
    sameSchool('lessons_subject_fk', { schoolId: t.schoolId, column: t.subjectId }, subjects),
  ],
);

/** A teacher's signature on a lesson (several in co-teaching). */
export const lessonSignatures = pgTable(
  'lesson_signatures',
  {
    schoolId: tenantColumns().schoolId,
    lessonId: text('lesson_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    signedAt: timestamp('signed_at', { withTimezone: true }).notNull().defaultNow(),
    ...cancellationColumns(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.teacherId] }),
    sameSchool(
      'lesson_signatures_lesson_fk',
      { schoolId: t.schoolId, column: t.lessonId },
      lessons,
    ),
  ],
);

/** A grade as the teacher wrote it ("6+") and as a number (6.25 with the school's scale). */
export const grades = pgTable(
  'grades',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    subjectId: text('subject_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    date: date('date').notNull(),
    kind: gradeKindEnum('kind').notNull(),
    written: text('written').notNull(),
    value: numeric('value', { precision: 4, scale: 2 }).notNull(),
    weight: numeric('weight', { precision: 4, scale: 2 }).notNull().default('1'),
    comment: text('comment'),
    visibleToFamily: boolean('visible_to_family').notNull().default(true),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('grades', t),
    index('grades_student_subject_idx').on(t.studentId, t.subjectId),
    check('grades_value_check', sql`${t.value} > 0`),
    check('grades_weight_check', sql`${t.weight} >= 0`),
    sameSchool('grades_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
    sameSchool('grades_subject_fk', { schoolId: t.schoolId, column: t.subjectId }, subjects),
  ],
);

/** Absence, late entry, early exit or absence from single hours. */
export const attendanceEvents = pgTable(
  'attendance_events',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    date: date('date').notNull(),
    kind: attendanceKindEnum('kind').notNull(),
    // Late entry / early exit / hourly absence: from which hour, and how many minutes missed.
    slot: smallint('slot'),
    minutes: smallint('minutes'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('attendance_events', t),
    index('attendance_events_student_date_idx').on(t.studentId, t.date),
    check(
      'attendance_events_minutes_check',
      // `is not null` matters: a CHECK that evaluates to NULL passes.
      sql`(${t.kind} = 'absence' and ${t.minutes} is null) or (${t.kind} <> 'absence' and ${t.minutes} is not null and ${t.minutes} > 0)`,
    ),
    sameSchool(
      'attendance_events_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * Justification by a guardian, or by the student when of age; accepted by a teacher.
 * `countsAsDerogation`: covered by the deroghe of the collegio docenti for year validity
 * (DPR 122/2009, art. 14, c. 7).
 */
export const justifications = pgTable(
  'justifications',
  {
    ...tenantColumns(),
    attendanceEventId: text('attendance_event_id').notNull(),
    justifiedBy: text('justified_by')
      .notNull()
      .references(() => users.id),
    reason: text('reason').notNull(),
    countsAsDerogation: boolean('counts_as_derogation').notNull().default(false),
    acceptedBy: text('accepted_by').references(() => users.id),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('justifications', t),
    sameSchool(
      'justifications_event_fk',
      { schoolId: t.schoolId, column: t.attendanceEventId },
      attendanceEvents,
    ),
  ],
);

/** Disciplinary or didactic note; with no student attached it concerns the whole class. */
export const notes = pgTable(
  'notes',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    kind: noteKindEnum('kind').notNull(),
    date: date('date').notNull(),
    text: text('text').notNull(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    visibleToFamily: boolean('visible_to_family').notNull().default(true),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('notes', t),
    sameSchool(
      'notes_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

export const noteStudents = pgTable(
  'note_students',
  {
    schoolId: tenantColumns().schoolId,
    noteId: text('note_id').notNull(),
    studentId: text('student_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.noteId, t.studentId] }),
    sameSchool('note_students_note_fk', { schoolId: t.schoolId, column: t.noteId }, notes),
    sameSchool('note_students_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
  ],
);
