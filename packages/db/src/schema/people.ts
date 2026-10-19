import { boolean, date, index, pgTable, primaryKey, text, unique } from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { guardianRelationshipEnum, roleEnum } from './enums';
import { classGroups, studyGroups } from './structure';
import { users } from './users';

/** A role of a user in a school; several rows for several roles. */
export const memberships = pgTable(
  'memberships',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    role: roleEnum('role').notNull(),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
  },
  (t) => [
    tenantKey('memberships', t),
    unique('memberships_role_unique').on(t.schoolId, t.userId, t.role),
    index('memberships_user_idx').on(t.userId),
  ],
);

/** The student's record. Not necessarily a user: young students may never sign in. */
export const students = pgTable(
  'students',
  {
    ...tenantColumns(),
    userId: text('user_id').references(() => users.id),
    givenName: text('given_name').notNull(),
    familyName: text('family_name').notNull(),
    birthDate: date('birth_date').notNull(),
    // Codice fiscale: personal data, never logged, never sent to AI providers.
    taxCode: text('tax_code'),
  },
  (t) => [tenantKey('students', t), unique('students_tax_code_unique').on(t.schoolId, t.taxCode)],
);

/** A student in a class for a school year; dates record transfers in and out. */
export const enrollments = pgTable(
  'enrollments',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    classGroupId: text('class_group_id').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on'),
  },
  (t) => [
    tenantKey('enrollments', t),
    index('enrollments_class_idx').on(t.classGroupId),
    sameSchool('enrollments_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
    sameSchool(
      'enrollments_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/** A parent or guardian of a student, with what they may do. */
export const guardianships = pgTable(
  'guardianships',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    relationship: guardianRelationshipEnum('relationship').notNull(),
    canJustify: boolean('can_justify').notNull().default(true),
    receivesCommunications: boolean('receives_communications').notNull().default(true),
  },
  (t) => [
    tenantKey('guardianships', t),
    unique('guardianships_unique').on(t.studentId, t.userId),
    sameSchool('guardianships_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
  ],
);

/** Which enrolled students belong to a study group (the group may span several classes). */
export const studyGroupMembers = pgTable(
  'study_group_members',
  {
    schoolId: tenantColumns().schoolId,
    studyGroupId: text('study_group_id').notNull(),
    enrollmentId: text('enrollment_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.studyGroupId, t.enrollmentId] }),
    sameSchool(
      'study_group_members_group_fk',
      { schoolId: t.schoolId, column: t.studyGroupId },
      studyGroups,
    ),
    sameSchool(
      'study_group_members_enrollment_fk',
      { schoolId: t.schoolId, column: t.enrollmentId },
      enrollments,
    ),
  ],
);
