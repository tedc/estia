import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  unique,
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
import { consentAnswerEnum, consentFormKindEnum } from './enums';
import { students } from './people';
import { classGroups } from './structure';
import { users } from './users';

/**
 * A form to accept or refuse (authorisation, photo release, participation): one version of its
 * text, never edited. A new version is a new form pointing at the previous one, which is
 * withdrawn. Withdrawn by cancellation.
 */
export const consentForms = pgTable(
  'consent_forms',
  {
    ...tenantColumns(),
    kind: consentFormKindEnum('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    version: smallint('version').notNull().default(1),
    previousFormId: text('previous_form_id'),
    deadline: date('deadline'),
    // Both parents (every guardian who may act) must answer: a decision of greater importance
    // (c.c., art. 316). The answer stands once all accepted, or as soon as one refused.
    allGuardians: boolean('all_guardians').notNull().default(false),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('consent_forms', t),
    check('consent_forms_text_check', sql`btrim(${t.title}) <> '' and btrim(${t.body}) <> ''`),
    check('consent_forms_version_check', sql`${t.version} >= 1`),
    sameSchool(
      'consent_forms_previous_fk',
      { schoolId: t.schoolId, column: t.previousFormId },
      { schoolId: t.schoolId, id: t.id as AnyPgColumn },
    ),
  ],
);

/** A student the form is about, resolved at publication with their class then. */
export const consentRequests = pgTable(
  'consent_requests',
  {
    ...tenantColumns(),
    formId: text('form_id').notNull(),
    studentId: text('student_id').notNull(),
    classGroupId: text('class_group_id'),
  },
  (t) => [
    tenantKey('consent_requests', t),
    unique('consent_requests_unique').on(t.formId, t.studentId),
    index('consent_requests_student_idx').on(t.studentId),
    sameSchool(
      'consent_requests_form_fk',
      { schoolId: t.schoolId, column: t.formId },
      consentForms,
    ),
    sameSchool(
      'consent_requests_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'consent_requests_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/**
 * An answer: who gave it (a guardian, the student of age, or `paper`: the slip signed on paper and
 * recorded by the office, HYB-2, whose details are in `consent_paper_answers`) and when. An act: withdrawing the
 * consent cancels it, and a new answer can follow. One standing answer per request.
 */
export const consentResponses = pgTable(
  'consent_responses',
  {
    ...tenantColumns(),
    requestId: text('request_id').notNull(),
    answer: consentAnswerEnum('answer').notNull(),
    respondedBy: text('responded_by')
      .notNull()
      .references(() => users.id),
    respondentRole: text('respondent_role').notNull(),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('consent_responses', t),
    uniqueIndex('consent_responses_standing_unique')
      .on(t.requestId)
      .where(sql`${t.cancelledAt} is null`),
    check(
      'consent_responses_role_check',
      sql`${t.respondentRole} in ('guardian', 'self', 'paper')`,
    ),
    sameSchool(
      'consent_responses_request_fk',
      { schoolId: t.schoolId, column: t.requestId },
      consentRequests,
    ),
  ],
);

/**
 * The answer of one guardian to a form that needs all of them (`consent_forms.all_guardians`):
 * the request's answer (`consent_responses`) follows from these. An act: cancelled, never edited.
 */
export const consentGuardianAnswers = pgTable(
  'consent_guardian_answers',
  {
    ...tenantColumns(),
    requestId: text('request_id').notNull(),
    guardianId: text('guardian_id')
      .notNull()
      .references(() => users.id),
    answer: consentAnswerEnum('answer').notNull(),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('consent_guardian_answers', t),
    uniqueIndex('consent_guardian_answers_standing_unique')
      .on(t.requestId, t.guardianId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'consent_guardian_answers_request_fk',
      { schoolId: t.schoolId, column: t.requestId },
      consentRequests,
    ),
  ],
);

/**
 * A slip signed on paper and recorded by the office (HYB-2): the answer itself is the
 * `consent_responses` row it made (`respondent_role = 'paper'`, `responded_by` = the office), here
 * what the sheet carries: the date written on it and who signed (the guardians, one or two, or the
 * student of age). An act: cancelled with a reason, together with its answer, never deleted.
 */
export const consentPaperAnswers = pgTable(
  'consent_paper_answers',
  {
    ...tenantColumns(),
    responseId: text('response_id').notNull(),
    requestId: text('request_id').notNull(),
    signedOn: date('signed_on').notNull(),
    signer: text('signer').notNull(),
    guardianId: text('guardian_id').references(() => users.id),
    secondGuardianId: text('second_guardian_id').references(() => users.id),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('consent_paper_answers', t),
    standingRecordIndex('consent_paper_answers_standing_unique', t, t.responseId),
    index('consent_paper_answers_request_idx').on(t.requestId),
    check(
      'consent_paper_answers_signer_check',
      sql`(${t.signer} = 'self' and ${t.guardianId} is null and ${t.secondGuardianId} is null) or (${t.signer} = 'guardian' and ${t.guardianId} is not null and ${t.secondGuardianId} is distinct from ${t.guardianId})`,
    ),
    sameSchool(
      'consent_paper_answers_response_fk',
      { schoolId: t.schoolId, column: t.responseId },
      consentResponses,
    ),
    sameSchool(
      'consent_paper_answers_request_fk',
      { schoolId: t.schoolId, column: t.requestId },
      consentRequests,
    ),
  ],
);
