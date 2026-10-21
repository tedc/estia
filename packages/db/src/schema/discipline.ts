import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, primaryKey, smallint, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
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
