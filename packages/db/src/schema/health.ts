import { sql } from 'drizzle-orm';
import { check, index, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { healthNoteKindEnum } from './enums';
import { students } from './people';
import { users } from './users';

/**
 * What the class teachers must know for a student's safety: life-saving medication, a severe
 * allergy. Health data (GDPR art. 9): written by the administration, read only by it and by the
 * student's class teachers, every read audited. Never edited: a change cancels and adds a note.
 */
export const studentHealthNotes = pgTable(
  'student_health_notes',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    kind: healthNoteKindEnum('kind').notNull(),
    text: text('text').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('student_health_notes', t),
    index('student_health_notes_student_idx').on(t.studentId),
    check('student_health_notes_text_check', sql`btrim(${t.text}) <> ''`),
    sameSchool(
      'student_health_notes_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
