import { sql } from 'drizzle-orm';
import { boolean, check, date, index, pgTable, smallint, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { gradeKindEnum } from './enums';
import { students } from './people';
import { subjects } from './structure';
import { users } from './users';

/**
 * A judgement of an everyday test (ORD-8, `gjd_…`): «Distinto» instead of a mark, on the scale
 * of the school for the level of the class. Beside `grades`, which keeps its number mandatory:
 * judgements never enter a mean. `rank` is the place in the scale (1 the best) and `scale_size`
 * how long the scale was that day, so the trend reads the same if the school changes it later.
 * An act of the register: never deleted nor rewritten, only cancelled with a reason.
 */
export const gradeJudgements = pgTable(
  'grade_judgements',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    subjectId: text('subject_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    date: date('date').notNull(),
    kind: gradeKindEnum('kind').notNull(),
    judgement: text('judgement').notNull(),
    rank: smallint('rank').notNull(),
    scaleSize: smallint('scale_size').notNull(),
    comment: text('comment'),
    visibleToFamily: boolean('visible_to_family').notNull().default(true),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('grade_judgements', t),
    index('grade_judgements_student_subject_idx').on(t.studentId, t.subjectId),
    check(
      'grade_judgements_rank_check',
      sql`${t.scaleSize} between 2 and 10 and ${t.rank} between 1 and ${t.scaleSize}
        and btrim(${t.judgement}) <> ''`,
    ),
    sameSchool(
      'grade_judgements_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'grade_judgements_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);
