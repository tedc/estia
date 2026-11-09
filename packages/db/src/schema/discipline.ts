import { sql } from 'drizzle-orm';
import {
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
import {
  cancellationColumns,
  paperRecordColumns,
  sameSchool,
  standingRecordIndex,
  tenantColumns,
  tenantKey,
} from './columns';
import { disciplinaryBodyEnum, disciplinaryMeasureKindEnum } from './enums';
import { students } from './people';
import { notes } from './register';
import { users } from './users';

/**
 * A disciplinary measure (provvedimento disciplinare) about one student, decided by a body (class
 * council, school council): kind, dates, days of suspension, the disciplinary notes it follows.
 * Restricted: the presidenza, the student's teachers, guardians and the student. An act.
 */
export const disciplinaryMeasures = pgTable(
  'disciplinary_measures',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    body: disciplinaryBodyEnum('body').notNull(),
    kind: disciplinaryMeasureKindEnum('kind').notNull(),
    decidedOn: date('decided_on').notNull(),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    days: smallint('days'),
    description: text('description').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('disciplinary_measures', t),
    index('disciplinary_measures_student_idx').on(t.studentId),
    check(
      'disciplinary_measures_days_check',
      // `is not null` matters: a CHECK that evaluates to NULL passes.
      sql`(${t.kind} in ('suspension', 'suspension_with_attendance') and ${t.days} is not null and ${t.days} > 0 and ${t.startsOn} is not null) or (${t.kind} not in ('suspension', 'suspension_with_attendance') and ${t.days} is null)`,
    ),
    check(
      'disciplinary_measures_dates_check',
      sql`(${t.startsOn} is null or ${t.startsOn} >= ${t.decidedOn}) and (${t.endsOn} is null or (${t.startsOn} is not null and ${t.endsOn} >= ${t.startsOn}))`,
    ),
    check('disciplinary_measures_description_check', sql`btrim(${t.description}) <> ''`),
    sameSchool(
      'disciplinary_measures_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/** The disciplinary notes a measure follows. */
export const disciplinaryMeasureNotes = pgTable(
  'disciplinary_measure_notes',
  {
    schoolId: tenantColumns().schoolId,
    measureId: text('measure_id').notNull(),
    noteId: text('note_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.measureId, t.noteId] }),
    sameSchool(
      'disciplinary_measure_notes_measure_fk',
      { schoolId: t.schoolId, column: t.measureId },
      disciplinaryMeasures,
    ),
    sameSchool(
      'disciplinary_measure_notes_note_fk',
      { schoolId: t.schoolId, column: t.noteId },
      notes,
    ),
  ],
);

/**
 * An appeal against a disciplinary measure to the organo di garanzia (DPR 249/1998, art. 5):
 * filed by a guardian or by the student of age, decided once. An accepted appeal annuls the
 * measure. Restricted like the measure.
 */
export const disciplinaryAppeals = pgTable(
  'disciplinary_appeals',
  {
    ...tenantColumns(),
    measureId: text('measure_id').notNull(),
    filedOn: date('filed_on').notNull(),
    filedBy: text('filed_by')
      .notNull()
      .references(() => users.id),
    grounds: text('grounds').notNull(),
    // How it reached the school (HYB-8): 'register' (filed there by the family), 'paper' or 'pec'
    // (recorded by the office, `filedBy` is who recorded it, `filedOn` the day it was presented).
    via: text('via').notNull().default('register'),
    // Who signed an appeal that came on paper or by PEC; null for one filed in the register.
    signerName: text('signer_name'),
    outcome: text('outcome'),
    decidedOn: date('decided_on'),
    decidedBy: text('decided_by').references(() => users.id),
    decisionReason: text('decision_reason'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('disciplinary_appeals', t),
    index('disciplinary_appeals_measure_idx').on(t.measureId),
    check('disciplinary_appeals_grounds_check', sql`btrim(${t.grounds}) <> ''`),
    check(
      'disciplinary_appeals_via_check',
      sql`(${t.via} = 'register' and ${t.signerName} is null) or (${t.via} in ('paper', 'pec') and ${t.signerName} is not null and btrim(${t.signerName}) <> '')`,
    ),
    check(
      'disciplinary_appeals_decision_check',
      sql`(${t.outcome} is null and ${t.decidedOn} is null and ${t.decidedBy} is null and ${t.decisionReason} is null) or (${t.outcome} in ('accepted', 'rejected') and ${t.decidedOn} is not null and ${t.decidedBy} is not null and ${t.decisionReason} is not null and btrim(${t.decisionReason}) <> '')`,
    ),
    sameSchool(
      'disciplinary_appeals_measure_fk',
      { schoolId: t.schoolId, column: t.measureId },
      disciplinaryMeasures,
    ),
  ],
);

/**
 * The family took notice of a measure in the register (HYB-8): who (a guardian, or the student)
 * and when (`createdAt`). Written once per person, never changed: like the presa visione of a
 * communication.
 */
export const disciplinaryMeasureViews = pgTable(
  'disciplinary_measure_views',
  {
    schoolId: tenantColumns().schoolId,
    measureId: text('measure_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.measureId, t.userId] }),
    sameSchool(
      'disciplinary_measure_views_measure_fk',
      { schoolId: t.schoolId, column: t.measureId },
      disciplinaryMeasures,
    ),
  ],
);

/**
 * «Consegnato e firmato» (HYB-8): the office records that the letter of a measure was handed to
 * the family and its receipt signed, on `deliveredOn`, by `signerName` (a guardian of the student,
 * `guardianUserId` when they have an account). A paper record (HYB-1): cancelled with a reason,
 * never deleted, one standing per measure; the scanned receipt is an attachment
 * (`disciplinary_measure_delivery`).
 */
export const disciplinaryMeasureDeliveries = pgTable(
  'disciplinary_measure_deliveries',
  {
    ...tenantColumns(),
    measureId: text('measure_id').notNull(),
    deliveredOn: date('delivered_on').notNull(),
    signerName: text('signer_name').notNull(),
    guardianUserId: text('guardian_user_id').references(() => users.id),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('disciplinary_measure_deliveries', t),
    standingRecordIndex('disciplinary_measure_deliveries_standing_unique', t, t.measureId),
    check('disciplinary_measure_deliveries_signer_check', sql`btrim(${t.signerName}) <> ''`),
    sameSchool(
      'disciplinary_measure_deliveries_measure_fk',
      { schoolId: t.schoolId, column: t.measureId },
      disciplinaryMeasures,
    ),
  ],
);

/**
 * The «visto» of a note given in the register (HYB-8) by a guardian of one of the students it is
 * about, or by the student: who and when (`createdAt`). Written once per person and student.
 */
export const noteViews = pgTable(
  'note_views',
  {
    schoolId: tenantColumns().schoolId,
    noteId: text('note_id').notNull(),
    studentId: text('student_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.noteId, t.studentId, t.userId] }),
    sameSchool('note_views_note_fk', { schoolId: t.schoolId, column: t.noteId }, notes),
    sameSchool('note_views_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
  ],
);

/**
 * «Visto firmato sul diario» (HYB-8): a teacher of the class (or the office) records that the
 * family signed the note on the student's diary. A paper record (HYB-1): cancelled with a reason,
 * never deleted, one standing per note and student.
 */
export const notePaperAcknowledgements = pgTable(
  'note_paper_acknowledgements',
  {
    ...tenantColumns(),
    noteId: text('note_id').notNull(),
    studentId: text('student_id').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('note_paper_acknowledgements', t),
    uniqueIndex('note_paper_acknowledgements_standing_unique')
      .on(t.schoolId, t.noteId, t.studentId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'note_paper_acknowledgements_note_fk',
      { schoolId: t.schoolId, column: t.noteId },
      notes,
    ),
    sameSchool(
      'note_paper_acknowledgements_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
