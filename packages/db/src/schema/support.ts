import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { supportCourseKindEnum, supportOutcomeEnum } from './enums';
import { students } from './people';
import { scrutinyDebts } from './scrutiny';
import { schoolYears, subjects } from './structure';
import { users } from './users';

/**
 * A recovery course, a help desk (sportello) or an enrichment course, organised by the school
 * and held by a teacher. Cancelled, never deleted.
 */
export const supportCourses = pgTable(
  'support_courses',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: supportCourseKindEnum('kind').notNull(),
    subjectId: text('subject_id'),
    title: text('title').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    capacity: smallint('capacity'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('support_courses', t),
    index('support_courses_year_idx').on(t.schoolYearId),
    check('support_courses_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check('support_courses_capacity_check', sql`${t.capacity} is null or ${t.capacity} > 0`),
    check(
      'support_courses_subject_check',
      sql`${t.kind} = 'enrichment' or ${t.subjectId} is not null`,
    ),
    check('support_courses_title_check', sql`btrim(${t.title}) <> ''`),
    sameSchool(
      'support_courses_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'support_courses_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);

/**
 * A student in a support course, possibly for a debt of the final scrutinio. Withdrawn by
 * cancellation; the outcome is written once by the course teacher.
 */
export const supportEnrollments = pgTable(
  'support_enrollments',
  {
    ...tenantColumns(),
    courseId: text('course_id').notNull(),
    studentId: text('student_id').notNull(),
    debtId: text('debt_id'),
    enrolledBy: text('enrolled_by')
      .notNull()
      .references(() => users.id),
    outcome: supportOutcomeEnum('outcome'),
    outcomeNote: text('outcome_note'),
    outcomeBy: text('outcome_by').references(() => users.id),
    outcomeAt: timestamp('outcome_at', { withTimezone: true }),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('support_enrollments', t),
    uniqueIndex('support_enrollments_unique')
      .on(t.courseId, t.studentId)
      .where(sql`${t.cancelledAt} is null`),
    index('support_enrollments_student_idx').on(t.studentId),
    check(
      'support_enrollments_outcome_check',
      sql`(${t.outcome} is null and ${t.outcomeBy} is null and ${t.outcomeAt} is null) or (${t.outcome} is not null and ${t.outcomeBy} is not null and ${t.outcomeAt} is not null)`,
    ),
    sameSchool(
      'support_enrollments_course_fk',
      { schoolId: t.schoolId, column: t.courseId },
      supportCourses,
    ),
    sameSchool(
      'support_enrollments_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'support_enrollments_debt_fk',
      { schoolId: t.schoolId, column: t.debtId },
      scrutinyDebts,
    ),
  ],
);

/** A meeting of a support course: an act of its register, cancelled not deleted. */
export const supportSessions = pgTable(
  'support_sessions',
  {
    ...tenantColumns(),
    courseId: text('course_id').notNull(),
    date: date('date').notNull(),
    durationMinutes: smallint('duration_minutes').notNull(),
    topic: text('topic').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('support_sessions', t),
    index('support_sessions_course_idx').on(t.courseId),
    check('support_sessions_duration_check', sql`${t.durationMinutes} between 1 and 480`),
    check('support_sessions_topic_check', sql`btrim(${t.topic}) <> ''`),
    sameSchool(
      'support_sessions_course_fk',
      { schoolId: t.schoolId, column: t.courseId },
      supportCourses,
    ),
  ],
);

/** Who was at a session: written with the session, never changed. */
export const supportAttendance = pgTable(
  'support_attendance',
  {
    schoolId: tenantColumns().schoolId,
    sessionId: text('session_id').notNull(),
    enrollmentId: text('enrollment_id').notNull(),
    present: boolean('present').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sessionId, t.enrollmentId] }),
    sameSchool(
      'support_attendance_session_fk',
      { schoolId: t.schoolId, column: t.sessionId },
      supportSessions,
    ),
    sameSchool(
      'support_attendance_enrollment_fk',
      { schoolId: t.schoolId, column: t.enrollmentId },
      supportEnrollments,
    ),
  ],
);
