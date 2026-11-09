import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { classEvents } from './class-events';
import {
  cancellationColumns,
  paperRecordColumns,
  sameSchool,
  standingRecordIndex,
  tenantColumns,
  tenantKey,
} from './columns';
import {
  attendanceAuthorisationEnum,
  attendanceKindEnum,
  gradeKindEnum,
  lessonTagEnum,
  noteKindEnum,
  signatureRoleEnum,
  substitutionKindEnum,
} from './enums';
import { guardianships, pickupDelegations, students } from './people';
import { earlyExitRequests, standingPermissions } from './presence';
import { classGroups, studyGroups, subjects, teachings } from './structure';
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

/**
 * Supplenza: a teacher covers one hour of a class for an absent colleague, authorised by the
 * principal or the vice-principal. It points at the absent teacher's teaching post (which must be
 * of the class) and lets the substitute sign that hour. An act: cancelled, never deleted.
 */
export const substitutions = pgTable(
  'substitutions',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    // The absent teacher's teaching post in this class.
    teachingId: text('teaching_id').notNull(),
    date: date('date').notNull(),
    slot: smallint('slot').notNull(),
    substituteId: text('substitute_id')
      .notNull()
      .references(() => users.id),
    authorisedBy: text('authorised_by')
      .notNull()
      .references(() => users.id),
    // When the substitute acknowledged it (presa visione): the presidenza knows whom to call.
    seenAt: timestamp('seen_at', { withTimezone: true }),
    // An anticipation (SUB-6): the substitute does now their own lesson of `moved_slot`, the
    // class's last hour, and the class leaves before it (the early exit is `class_event_id`).
    kind: substitutionKindEnum('kind').notNull().default('cover'),
    movedSlot: smallint('moved_slot'),
    classEventId: text('class_event_id'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('substitutions', t),
    index('substitutions_class_date_idx').on(t.classGroupId, t.date),
    index('substitutions_substitute_date_idx').on(t.substituteId, t.date),
    // One standing substitution per hour of a teaching post.
    uniqueIndex('substitutions_standing_unique')
      .on(t.schoolId, t.teachingId, t.date, t.slot)
      .where(sql`${t.cancelledAt} is null`),
    check('substitutions_slot_check', sql`${t.slot} between 1 and 12`),
    check(
      'substitutions_anticipation_check',
      // `is not null` matters: a CHECK that evaluates to NULL passes.
      sql`(${t.kind} = 'anticipation') = (${t.movedSlot} is not null and ${t.classEventId} is not null) and (${t.movedSlot} is null or ${t.movedSlot} between ${t.slot} + 1 and 12)`,
    ),
    sameSchool(
      'substitutions_class_event_fk',
      { schoolId: t.schoolId, column: t.classEventId },
      classEvents,
    ),
    sameSchool(
      'substitutions_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    foreignKey({
      name: 'substitutions_teaching_fk',
      columns: [t.schoolId, t.teachingId, t.classGroupId],
      foreignColumns: [teachings.schoolId, teachings.id, teachings.classGroupId],
    }),
  ],
);

/**
 * «Firmato sul foglio» (SUB-7): the office or the presidenza records in the register that the
 * substitute signed the paper sheet at the front desk for this substitution. Who and when are
 * the row; an act: cancelled with a reason, never deleted. One standing mark per substitution.
 * The model of a paper record (`paperRecordColumns`, `standingRecordIndex`, HYB-1).
 */
export const substitutionPaperSignatures = pgTable(
  'substitution_paper_signatures',
  {
    ...tenantColumns(),
    substitutionId: text('substitution_id').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('substitution_paper_signatures', t),
    standingRecordIndex('substitution_paper_signatures_standing_unique', t, t.substitutionId),
    sameSchool(
      'substitution_paper_signatures_substitution_fk',
      { schoolId: t.schoolId, column: t.substitutionId },
      substitutions,
    ),
  ],
);

/**
 * The signature sheet of a day (SUB-7), only so that its signed paper can be attached scanned
 * (attachments of kind `substitution_sheet`). One per school and day, made on the first upload.
 */
export const substitutionSheets = pgTable(
  'substitution_sheets',
  {
    ...tenantColumns(),
    date: date('date').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('substitution_sheets', t),
    uniqueIndex('substitution_sheets_day_unique').on(t.schoolId, t.date),
  ],
);

/**
 * A teacher's signature on a lesson (several in co-teaching), with the role it was signed in.
 * A substitute's signature carries the substitution that authorised it.
 */
export const lessonSignatures = pgTable(
  'lesson_signatures',
  {
    schoolId: tenantColumns().schoolId,
    lessonId: text('lesson_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    signedAt: timestamp('signed_at', { withTimezone: true }).notNull().defaultNow(),
    role: signatureRoleEnum('role').notNull(),
    substitutionId: text('substitution_id'),
    ...cancellationColumns(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.teacherId] }),
    check(
      'lesson_signatures_substitution_check',
      sql`(${t.role} = 'substitute' and ${t.substitutionId} is not null) or (${t.role} <> 'substitute' and ${t.substitutionId} is null)`,
    ),
    sameSchool(
      'lesson_signatures_lesson_fk',
      { schoolId: t.schoolId, column: t.lessonId },
      lessons,
    ),
    sameSchool(
      'lesson_signatures_substitution_fk',
      { schoolId: t.schoolId, column: t.substitutionId },
      substitutions,
    ),
  ],
);

/**
 * A correction of the topic of a lesson (REG-3): the text it replaced, who replaced it and when.
 * `lessons.topic` holds the current text; this table, insert-only, holds every previous one, so
 * the act is corrected but never lost. Written in the same transaction as the update of the topic.
 */
export const lessonTopicRevisions = pgTable(
  'lesson_topic_revisions',
  {
    ...tenantColumns(),
    lessonId: text('lesson_id').notNull(),
    previousTopic: text('previous_topic').notNull(),
    revisedBy: text('revised_by')
      .notNull()
      .references(() => users.id),
    revisedAt: timestamp('revised_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    tenantKey('lesson_topic_revisions', t),
    index('lesson_topic_revisions_lesson_idx').on(t.lessonId, t.revisedAt),
    sameSchool(
      'lesson_topic_revisions_lesson_fk',
      { schoolId: t.schoolId, column: t.lessonId },
      lessons,
    ),
  ],
);

/** Homework assigned with a lesson, due on a date (the agenda lists it by due date). */
export const homeworkAssignments = pgTable(
  'homework_assignments',
  {
    ...tenantColumns(),
    lessonId: text('lesson_id').notNull(),
    dueOn: date('due_on').notNull(),
    text: text('text').notNull(),
    assignedBy: text('assigned_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('homework_assignments', t),
    index('homework_assignments_lesson_idx').on(t.lessonId),
    index('homework_assignments_due_idx').on(t.dueOn),
    check('homework_assignments_text_check', sql`btrim(${t.text}) <> ''`),
    sameSchool(
      'homework_assignments_lesson_fk',
      { schoolId: t.schoolId, column: t.lessonId },
      lessons,
    ),
  ],
);

/**
 * A lesson counts towards hours required across subjects (Educazione civica, orientation). Set
 * when the lesson is recorded; like the lesson, never edited (a wrong tag: cancel the lesson).
 */
export const lessonTags = pgTable(
  'lesson_tags',
  {
    schoolId: tenantColumns().schoolId,
    lessonId: text('lesson_id').notNull(),
    tag: lessonTagEnum('tag').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.tag] }),
    sameSchool('lesson_tags_lesson_fk', { schoolId: t.schoolId, column: t.lessonId }, lessons),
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
    // Late entry / early exit: the clock time it happened, and who authorised it.
    clockTime: time('clock_time'),
    authorisation: attendanceAuthorisationEnum('authorisation'),
    authorisedBy: text('authorised_by').references(() => users.id),
    // The standing permission the event falls under (no justification needed).
    standingPermissionId: text('standing_permission_id'),
    // An early exit of a minor: the pickup delegation of the person who collected them.
    pickupDelegationId: text('pickup_delegation_id'),
    // An early exit asked by the family (HYB-5): the request it was recorded under.
    earlyExitRequestId: text('early_exit_request_id'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('attendance_events', t),
    check(
      'attendance_events_clock_check',
      sql`${t.kind} in ('late_entry', 'early_exit') or (${t.clockTime} is null and ${t.authorisation} is null)`,
    ),
    check(
      'attendance_events_authorisation_check',
      sql`(${t.authorisation} is null) = (${t.authorisedBy} is null)`,
    ),
    index('attendance_events_student_date_idx').on(t.studentId, t.date),
    check(
      'attendance_events_minutes_check',
      // `is not null` matters: a CHECK that evaluates to NULL passes.
      sql`(${t.kind} = 'absence' and ${t.minutes} is null) or (${t.kind} <> 'absence' and ${t.minutes} is not null and ${t.minutes} > 0)`,
    ),
    check(
      'attendance_events_permission_check',
      // ::text: the enum value is added in the same migration and cannot be used as a literal.
      sql`(coalesce(${t.authorisation}::text, '') = 'standing_permission') = (${t.standingPermissionId} is not null)`,
    ),
    check(
      'attendance_events_delegation_check',
      sql`${t.pickupDelegationId} is null or ${t.kind} = 'early_exit'`,
    ),
    sameSchool(
      'attendance_events_delegation_fk',
      { schoolId: t.schoolId, column: t.pickupDelegationId },
      pickupDelegations,
    ),
    check(
      'attendance_events_exit_request_check',
      sql`${t.earlyExitRequestId} is null or ${t.kind} = 'early_exit'`,
    ),
    sameSchool(
      'attendance_events_exit_request_fk',
      { schoolId: t.schoolId, column: t.earlyExitRequestId },
      earlyExitRequests,
    ),
    // One standing early exit per request.
    uniqueIndex('attendance_events_exit_request_idx')
      .on(t.schoolId, t.earlyExitRequestId)
      .where(sql`${t.earlyExitRequestId} is not null and ${t.cancelledAt} is null`),
    sameSchool(
      'attendance_events_permission_fk',
      { schoolId: t.schoolId, column: t.standingPermissionId },
      standingPermissions,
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
    // A dedicated motive beside the text (JUSTIFICATION_MOTIVES of the domain), null = ordinary.
    motive: text('motive'),
    countsAsDerogation: boolean('counts_as_derogation').notNull().default(false),
    acceptedBy: text('accepted_by').references(() => users.id),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    // Where it was given (HYB-4): 'register' (the family from its account) or 'paper' (the booklet
    // or the printed form, recorded by `justified_by`, a teacher or the office); JUSTIFICATION_CHANNELS.
    channel: text('channel').notNull().default('register'),
    // On paper: 'booklet' or 'form' (PAPER_JUSTIFICATION_DOCUMENTS); null when not said.
    paperDocument: text('paper_document'),
    // On paper: the guardian who signed it, or null with `signed_by_student` (the student of age).
    signedByGuardianId: text('signed_by_guardian_id'),
    signedByStudent: boolean('signed_by_student').notNull().default(false),
    // On paper: the date written on it.
    signedOn: date('signed_on'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('justifications', t),
    check(
      'justifications_motive_check',
      sql`${t.motive} is null or ${t.motive} in ('sport_competition', 'sport_training')`,
    ),
    sameSchool(
      'justifications_event_fk',
      { schoolId: t.schoolId, column: t.attendanceEventId },
      attendanceEvents,
    ),
    sameSchool(
      'justifications_signed_by_guardian_fk',
      { schoolId: t.schoolId, column: t.signedByGuardianId },
      guardianships,
    ),
    check(
      'justifications_signer_check',
      sql`not (${t.signedByStudent} and ${t.signedByGuardianId} is not null)`,
    ),
  ],
);

/**
 * A category of note the school defines (CONF-5, 8/11): disciplinary, didactic, merit, missing
 * homework or materials, information only… `base_kind` is the stable kind the API gives its
 * notes; `counts_for_risk` says whether they count as disciplinary (risk of dropping out, notes a
 * disciplinary measure may cite); `visible_to_family` is the default of a new note. Changed in
 * place (every change is in audit_log); archived, never deleted, since old notes point at it.
 */
export const noteCategories = pgTable(
  'note_categories',
  {
    ...tenantColumns(),
    label: text('label').notNull(),
    baseKind: noteKindEnum('base_kind').notNull(),
    countsForRisk: boolean('counts_for_risk').notNull().default(false),
    visibleToFamily: boolean('visible_to_family').notNull().default(true),
    position: smallint('position').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (t) => [
    tenantKey('note_categories', t),
    check('note_categories_label_check', sql`length(${t.label}) between 1 and 60`),
  ],
);

/** Disciplinary or didactic note; with no student attached it concerns the whole class. */
export const notes = pgTable(
  'notes',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    kind: noteKindEnum('kind').notNull(),
    // The school's category (CONF-5); null = written before 8/11 or the school has none.
    categoryId: text('category_id'),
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
    sameSchool(
      'notes_category_fk',
      { schoolId: t.schoolId, column: t.categoryId },
      { schoolId: noteCategories.schoolId, id: noteCategories.id },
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
