import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { bodyMeetings } from './bodies';
import {
  cancellationColumns,
  paperRecordColumns,
  sameSchool,
  tenantColumns,
  tenantKey,
} from './columns';
import { planApprovalStageEnum, planSignatureKindEnum, studentPlanKindEnum } from './enums';
import { students } from './people';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * A version of a student's PEI, PDP or PFI. PEI and PDP are health-related, restricted data (GDPR art. 9): every
 * read is audited. Versions are never overwritten: a change is a new row with the next number,
 * and the application role has no UPDATE or DELETE here.
 */
export const studentPlans = pgTable(
  'student_plans',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    kind: studentPlanKindEnum('kind').notNull(),
    version: smallint('version').notNull(),
    // { [sectionKey]: { text } }, keys from packages/domain/src/student-plans.ts.
    sections: jsonb('sections').notNull(),
    // [{ kind: compensatory | dispensatory, text, subjectId | null }]: the compact list the class
    // teachers see (packages/domain/src/student-plans.ts › PlanMeasure). Versions before it: [].
    measures: jsonb('measures').notNull().default([]),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('student_plans', t),
    unique('student_plans_version_unique').on(
      t.schoolId,
      t.studentId,
      t.schoolYearId,
      t.kind,
      t.version,
    ),
    index('student_plans_student_idx').on(t.studentId),
    check('student_plans_version_check', sql`${t.version} > 0`),
    check('student_plans_measures_check', sql`jsonb_typeof(${t.measures}) = 'array'`),
    sameSchool('student_plans_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
    sameSchool(
      'student_plans_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/**
 * The approval of a version: by the GLO for a PEI, by the class council for a PDP or a PFI, on a
 * date, optionally with the meeting whose minutes record it. Once per version; a mistaken one is
 * annulled with a reason, never deleted. The plan in force is the latest approved version.
 */
export const studentPlanApprovals = pgTable(
  'student_plan_approvals',
  {
    ...tenantColumns(),
    planId: text('plan_id').notNull(),
    stage: planApprovalStageEnum('stage').notNull(),
    decidedOn: date('decided_on').notNull(),
    meetingId: text('meeting_id'),
    approvedBy: text('approved_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('student_plan_approvals', t),
    uniqueIndex('student_plan_approvals_plan_unique')
      .on(t.planId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'student_plan_approvals_plan_fk',
      { schoolId: t.schoolId, column: t.planId },
      studentPlans,
    ),
    sameSchool(
      'student_plan_approvals_meeting_fk',
      { schoolId: t.schoolId, column: t.meetingId },
      bodyMeetings,
    ),
  ],
);

/**
 * A guardian (or the student, for their own PFI) acknowledging or signing an approved version
 * in the register, with their own account: who and when. One standing signature per person and
 * version; a signature given by mistake is cancelled with a reason (HYB-6), never deleted.
 */
export const studentPlanSignatures = pgTable(
  'student_plan_signatures',
  {
    ...tenantColumns(),
    planId: text('plan_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    kind: planSignatureKindEnum('kind').notNull(),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('student_plan_signatures', t),
    uniqueIndex('student_plan_signatures_standing_unique')
      .on(t.planId, t.userId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'student_plan_signatures_plan_fk',
      { schoolId: t.schoolId, column: t.planId },
      studentPlans,
    ),
  ],
);

/**
 * «Firmato su carta» (HYB-6): who keeps special-category data records that a guardian (or the
 * student) signed the printed version, at the GLO table or at the front desk, on the date written
 * on the sheet. A paper record of HYB-1 (`paperRecordColumns`): who recorded it and when are the
 * row; cancelled with a reason, never deleted. One standing record per version and signer: the
 * guardian's user, or the student (`signer_role = 'student'`, no user: they may have no account).
 * The scanned sheet is an optional attachment of the plan (`student_plan`).
 */
export const studentPlanPaperSignatures = pgTable(
  'student_plan_paper_signatures',
  {
    ...tenantColumns(),
    planId: text('plan_id').notNull(),
    signerRole: text('signer_role').notNull(),
    signerUserId: text('signer_user_id').references(() => users.id),
    kind: planSignatureKindEnum('kind').notNull(),
    signedOn: date('signed_on').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('student_plan_paper_signatures', t),
    uniqueIndex('student_plan_paper_signatures_standing_unique')
      .on(t.schoolId, t.planId, t.signerRole, sql`coalesce(${t.signerUserId}, '')`)
      .where(sql`${t.cancelledAt} is null`),
    index('student_plan_paper_signatures_plan_idx').on(t.planId),
    check(
      'student_plan_paper_signatures_signer_check',
      sql`(${t.signerRole} = 'guardian' and ${t.signerUserId} is not null) or (${t.signerRole} = 'student' and ${t.signerUserId} is null)`,
    ),
    sameSchool(
      'student_plan_paper_signatures_plan_fk',
      { schoolId: t.schoolId, column: t.planId },
      studentPlans,
    ),
  ],
);

/**
 * The tutor of a student's PFI for a school year: a teacher of the class, appointed by the
 * presidenza (D.Lgs. 61/2017, art. 5; DM 92/2018, art. 3). One at a time; a change annuls the
 * appointment and records a new one.
 */
export const pfiTutors = pgTable(
  'pfi_tutors',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    appointedBy: text('appointed_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('pfi_tutors', t),
    uniqueIndex('pfi_tutors_current_unique')
      .on(t.studentId, t.schoolYearId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool('pfi_tutors_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
    sameSchool(
      'pfi_tutors_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/**
 * That a student needs a PEI (certification under L. 104/1992) or a PDP (DSA diagnosis under
 * L. 170/2010, or other special needs decided by the class council), recorded by the office
 * before any version exists: the deadlines count the student from then on. Special-category
 * data (GDPR art. 9): the basis only, never the document; annulled, never deleted.
 */
export const studentPlanNeeds = pgTable(
  'student_plan_needs',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    kind: studentPlanKindEnum('kind').notNull(),
    basis: text('basis').notNull(),
    recordedOn: date('recorded_on').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('student_plan_needs', t),
    uniqueIndex('student_plan_needs_unique')
      .on(t.studentId, t.kind)
      .where(sql`${t.cancelledAt} is null`),
    check(
      'student_plan_needs_basis_check',
      sql`${t.basis} in ('l104_certification', 'dsa_diagnosis', 'other_special_needs')`,
    ),
    check('student_plan_needs_kind_check', sql`${t.kind}::text in ('pei', 'pdp')`),
    sameSchool(
      'student_plan_needs_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
