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
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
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
 * An answer: who gave it (a guardian, or the student of age) and when. An act: withdrawing the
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
    check('consent_responses_role_check', sql`${t.respondentRole} in ('guardian', 'self')`),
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
