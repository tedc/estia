import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { enrollmentEndReasonEnum, guardianRelationshipEnum, roleEnum } from './enums';
import { campuses, classGroups, studyGroups } from './structure';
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
    // The plesso a member of the personnel works in (ATA staff above all); null = the whole school.
    campusId: text('campus_id'),
    // The name this school wrote for the person (SEC-8): lists show it, never the name another
    // school chose. Null on rows before it existed: the account's name.
    displayName: text('display_name'),
    // An invitation (SEC-8): a person who already had an account and no role in this school
    // takes the role only once they accept it after signing in. Null = in force from the start.
    invitedAt: timestamp('invited_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    declinedAt: timestamp('declined_at', { withTimezone: true }),
  },
  (t) => [
    tenantKey('memberships', t),
    check(
      'memberships_invitation_check',
      sql`(${t.acceptedAt} is null and ${t.declinedAt} is null) or (${t.invitedAt} is not null and (${t.acceptedAt} is null or ${t.declinedAt} is null))`,
    ),
    sameSchool('memberships_campus_fk', { schoolId: t.schoolId, column: t.campusId }, campuses),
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
    // Why it ended (transfer, withdrawal, class change, end of the year) and where to.
    endReason: enrollmentEndReasonEnum('end_reason'),
    endNote: text('end_note'),
    destination: text('destination'),
  },
  (t) => [
    tenantKey('enrollments', t),
    check('enrollments_end_check', sql`${t.endsOn} is null or ${t.endsOn} >= ${t.startsOn}`),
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
    // A court excluded this guardian: they see nothing and are not shown (reason kept).
    accessDenied: boolean('access_denied').notNull().default(false),
    accessDeniedReason: text('access_denied_reason'),
  },
  (t) => [
    tenantKey('guardianships', t),
    check(
      'guardianships_access_denied_check',
      sql`not ${t.accessDenied} or (${t.accessDeniedReason} is not null and btrim(${t.accessDeniedReason}) <> '')`,
    ),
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

/**
 * A person a guardian delegates to pick up a minor student (early exit, end of the day). Their
 * name and identity document, checked at the door. Revoked by cancellation.
 */
export const pickupDelegations = pgTable(
  'pickup_delegations',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    delegateName: text('delegate_name').notNull(),
    // Kind and number of the identity document: personal data, shown only to who checks it.
    identityDocument: text('identity_document').notNull(),
    validFrom: date('valid_from').notNull(),
    validTo: date('valid_to'),
    // Who entered it: the guardian in the register, the office for a paper form.
    grantedBy: text('granted_by')
      .notNull()
      .references(() => users.id),
    // A paper form recorded by the office (HYB-5): the guardian who signed it, the date on it.
    signedBy: text('signed_by').references(() => users.id),
    signedOn: date('signed_on'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('pickup_delegations', t),
    check('pickup_delegations_paper_check', sql`(${t.signedBy} is null) = (${t.signedOn} is null)`),
    index('pickup_delegations_student_idx').on(t.studentId),
    check(
      'pickup_delegations_dates_check',
      sql`${t.validTo} is null or ${t.validTo} >= ${t.validFrom}`,
    ),
    check(
      'pickup_delegations_names_check',
      sql`btrim(${t.delegateName}) <> '' and btrim(${t.identityDocument}) <> ''`,
    ),
    sameSchool(
      'pickup_delegations_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * The choice of a student of age about what their guardians still see, area by area (FAM-1). An
 * act: a new choice is a new row, the latest one stands, none is ever changed or deleted.
 */
export const adultStudentConsents = pgTable(
  'adult_student_consents',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    // Grades, attendance, notes, documents and meetings.
    record: boolean('record').notNull(),
    communications: boolean('communications').notNull(),
    // The student's own account: nobody else chooses for them.
    decidedBy: text('decided_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('adult_student_consents', t),
    index('adult_student_consents_student_idx').on(t.studentId, t.createdAt),
    sameSchool(
      'adult_student_consents_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
