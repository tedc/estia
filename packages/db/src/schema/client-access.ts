import { sql } from 'drizzle-orm';
import { check, index, numeric, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { assessments } from './agenda';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { grades } from './register';
import { users } from './users';

/**
 * An external tool the school registers (PRV-2), such as apps/verifica or apps/orario: a
 * public OAuth 2 client, without a secret, that may only come back to its exact redirect
 * addresses and ask for the scopes the school allowed it. Renamed or archived, never deleted:
 * its grants and proposals point at it.
 */
export const apiClients = pgTable(
  'api_clients',
  {
    ...tenantColumns(),
    name: text('name').notNull(),
    redirectUris: text('redirect_uris').array().notNull(),
    // CLIENT_SCOPES of the domain the school allows this tool.
    scopes: text('scopes').array().notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (t) => [
    tenantKey('api_clients', t),
    check('api_clients_name_check', sql`length(${t.name}) between 1 and 80`),
    check('api_clients_redirect_uris_check', sql`cardinality(${t.redirectUris}) between 1 and 10`),
    check(
      'api_clients_scopes_check',
      sql`cardinality(${t.scopes}) > 0 and ${t.scopes} <@ '{assessments.read,grade_proposals.write,substitutions.read,substitution_proposals.write,timetable.read,timetable_proposals.write}'::text[]`,
    ),
  ],
);

/**
 * A teacher's consent to a tool: the authorization code (exchanged once, within a minute, with
 * the PKCE verifier) and then the access token. Only hashes are stored. Revoked by the teacher or
 * the presidenza, never deleted: the audit_log of every call points at it.
 */
export const clientGrants = pgTable(
  'client_grants',
  {
    ...tenantColumns(),
    clientId: text('client_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    scopes: text('scopes').array().notNull(),
    // How the teacher was signed in when consenting: the roles of the token follow the same rule.
    signInMethod: text('sign_in_method').notNull(),
    redirectUri: text('redirect_uri').notNull(),
    codeHash: text('code_hash').notNull(),
    codeChallenge: text('code_challenge').notNull(),
    codeExpiresAt: timestamp('code_expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    tokenHash: text('token_hash'),
    tokenExpiresAt: timestamp('token_expires_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: text('revoked_by').references(() => users.id),
  },
  (t) => [
    tenantKey('client_grants', t),
    uniqueIndex('client_grants_code_hash_unique').on(t.codeHash),
    uniqueIndex('client_grants_token_hash_unique').on(t.tokenHash),
    index('client_grants_user_idx').on(t.userId),
    check(
      'client_grants_token_check',
      sql`(${t.tokenHash} is null) = (${t.usedAt} is null) and (${t.tokenHash} is null) = (${t.tokenExpiresAt} is null)`,
    ),
    check('client_grants_revoked_check', sql`(${t.revokedAt} is null) = (${t.revokedBy} is null)`),
    sameSchool('client_grants_client_fk', { schoolId: t.schoolId, column: t.clientId }, apiClients),
  ],
);

/**
 * A grade a tool proposes for a student on one of the teacher's assessments (PRV-2): it becomes a
 * grade only when the teacher confirms it in the register (`grade_id`). The points stay here, read
 * only by the teacher and the presidenza (and only if the school keeps them): never copied to the
 * grade, never in an endpoint of students or families. Discarded (cancelled), never deleted.
 */
export const gradeProposals = pgTable(
  'grade_proposals',
  {
    ...tenantColumns(),
    assessmentId: text('assessment_id').notNull(),
    studentId: text('student_id').notNull(),
    grantId: text('grant_id').notNull(),
    proposedBy: text('proposed_by')
      .notNull()
      .references(() => users.id),
    // As the tool wrote it ("7+"), read with the school's scale when it arrived.
    written: text('written').notNull(),
    value: numeric('value', { precision: 4, scale: 2 }).notNull(),
    comment: text('comment'),
    points: numeric('points', { precision: 6, scale: 2 }),
    maxPoints: numeric('max_points', { precision: 6, scale: 2 }),
    gradeId: text('grade_id'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    confirmedBy: text('confirmed_by').references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('grade_proposals', t),
    index('grade_proposals_assessment_idx').on(t.assessmentId),
    // One proposal waiting per student and assessment: a new one replaces it.
    uniqueIndex('grade_proposals_pending_unique')
      .on(t.schoolId, t.assessmentId, t.studentId)
      .where(sql`${t.confirmedAt} is null and ${t.cancelledAt} is null`),
    check('grade_proposals_value_check', sql`${t.value} > 0`),
    check(
      'grade_proposals_points_check',
      sql`(${t.points} is null or (${t.maxPoints} is not null and ${t.points} >= 0 and ${t.points} <= ${t.maxPoints})) and (${t.maxPoints} is null or ${t.maxPoints} > 0)`,
    ),
    check(
      'grade_proposals_confirmed_check',
      sql`(${t.confirmedAt} is null) = (${t.gradeId} is null) and (${t.confirmedAt} is null) = (${t.confirmedBy} is null) and (${t.confirmedAt} is null or ${t.cancelledAt} is null)`,
    ),
    sameSchool(
      'grade_proposals_assessment_fk',
      { schoolId: t.schoolId, column: t.assessmentId },
      assessments,
    ),
    sameSchool(
      'grade_proposals_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'grade_proposals_grant_fk',
      { schoolId: t.schoolId, column: t.grantId },
      clientGrants,
    ),
    sameSchool('grade_proposals_grade_fk', { schoolId: t.schoolId, column: t.gradeId }, grades),
  ],
);
