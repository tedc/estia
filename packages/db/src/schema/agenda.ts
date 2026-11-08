import { date, index, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { assessmentKindEnum } from './enums';
import { classGroups, studyGroups, subjects } from './structure';
import { users } from './users';

/**
 * A planned assessment (verifica) of a class. Planning is traced like an act: never deleted,
 * cancelled once with a reason, so families and colleagues can rely on the agenda.
 * Homework is not here: it is `lessons.homework`, written with the lesson.
 */
export const assessments = pgTable(
  'assessments',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    // For a study group of the class (a language, an articulation): it counts in the limits only
    // for its members (REG-6). Null: the whole class.
    studyGroupId: text('study_group_id'),
    subjectId: text('subject_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    date: date('date').notNull(),
    kind: assessmentKindEnum('kind').notNull(),
    description: text('description').notNull().default(''),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('assessments', t),
    index('assessments_class_date_idx').on(t.classGroupId, t.date),
    sameSchool(
      'assessments_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'assessments_study_group_fk',
      { schoolId: t.schoolId, column: t.studyGroupId },
      studyGroups,
    ),
    sameSchool('assessments_subject_fk', { schoolId: t.schoolId, column: t.subjectId }, subjects),
  ],
);
