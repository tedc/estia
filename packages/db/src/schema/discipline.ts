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
