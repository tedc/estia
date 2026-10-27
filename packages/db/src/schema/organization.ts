import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { staffAssignmentKindEnum } from './enums';
import { campuses, classGroups, schoolYears } from './structure';
import { users } from './users';

/**
 * A standing assignment of the organigram of a school year (incarico): a collaborator of the
 * principal, the head of a plesso, a funzione strumentale, a referent, a class tutor, the digital
 * animator, a figure of the safety. Recorded by the presidenza, ended by its date or cancelled.
 * Working groups and committees are collegial bodies; class coordinators sit on the class.
 */
export const staffAssignments = pgTable(
  'staff_assignments',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    kind: staffAssignmentKindEnum('kind').notNull(),
    // What the assignment is, e.g. «Area 2 – Inclusione», «Referente bullismo».
    title: text('title').notNull(),
    // The class of a class tutor (PCTO, work placement).
    classGroupId: text('class_group_id'),
    // The plesso of its head.
    campusId: text('campus_id'),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_assignments', t),
    index('staff_assignments_year_idx').on(t.schoolYearId, t.kind),
    index('staff_assignments_user_idx').on(t.userId),
    check('staff_assignments_title_check', sql`btrim(${t.title}) <> ''`),
    check(
      'staff_assignments_dates_check',
      sql`${t.endsOn} is null or ${t.endsOn} >= ${t.startsOn}`,
    ),
    sameSchool(
      'staff_assignments_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'staff_assignments_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'staff_assignments_campus_fk',
      { schoolId: t.schoolId, column: t.campusId },
      campuses,
    ),
  ],
);
