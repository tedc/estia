import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { employmentKindEnum } from './enums';
import { protocolEntries } from './protocol';
import { staffContracts } from './staff-requests';
import { campuses, classGroups, subjects } from './structure';
import { users } from './users';

/**
 * An aspirant in a graduatoria d'istituto (PERS-9), imported from a file: the ranking (classe di
 * concorso or ATA profile), band and position. A new file of the same ranking cancels the old
 * entries (never deleted: past convocations point at them).
 */
export const hiringRankingEntries = pgTable(
  'hiring_ranking_entries',
  {
    ...tenantColumns(),
    ranking: text('ranking').notNull(),
    band: smallint('band').notNull(),
    position: integer('position').notNull(),
    score: numeric('score', { precision: 7, scale: 2 }),
    familyName: text('family_name').notNull(),
    givenName: text('given_name').notNull(),
    taxCode: text('tax_code').notNull(),
    email: text('email').notNull(),
    importedBy: text('imported_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('hiring_ranking_entries', t),
    uniqueIndex('hiring_ranking_entries_place_unique')
      .on(t.schoolId, t.ranking, t.band, t.position)
      .where(sql`${t.cancelledAt} is null`),
    index('hiring_ranking_entries_tax_code_idx').on(t.taxCode),
    check('hiring_ranking_entries_band_check', sql`${t.band} between 1 and 3`),
    check('hiring_ranking_entries_position_check', sql`${t.position} > 0`),
  ],
);

/**
 * A post to fill with a substitute: from which ranking, which role, hours, from and to, why (for
 * the office only), where. Cancelled with a reason, never deleted; filled when a convocation of
 * it is accepted.
 */
export const hiringPosts = pgTable(
  'hiring_posts',
  {
    ...tenantColumns(),
    ranking: text('ranking').notNull(),
    role: text('role').notNull(),
    employmentKind: employmentKindEnum('employment_kind').notNull(),
    weeklyMinutes: smallint('weekly_minutes').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    reason: text('reason').notNull(),
    campusId: text('campus_id'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('hiring_posts', t),
    sameSchool('hiring_posts_campus_fk', { schoolId: t.schoolId, column: t.campusId }, campuses),
    check(
      'hiring_posts_role_check',
      sql`${t.role} in ('teacher', 'technical_assistant', 'school_assistant', 'admin_assistant_students', 'admin_assistant_staff')`,
    ),
    check('hiring_posts_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check('hiring_posts_weekly_minutes_check', sql`${t.weeklyMinutes} between 60 and 3000`),
  ],
);

/** The cattedra of a post: a class and a subject the teacher takes once hired. Insert only. */
export const hiringPostClasses = pgTable(
  'hiring_post_classes',
  {
    ...tenantColumns(),
    postId: text('post_id').notNull(),
    classGroupId: text('class_group_id').notNull(),
    subjectId: text('subject_id').notNull(),
  },
  (t) => [
    tenantKey('hiring_post_classes', t),
    unique('hiring_post_classes_unique').on(t.postId, t.classGroupId, t.subjectId),
    sameSchool(
      'hiring_post_classes_post_fk',
      { schoolId: t.schoolId, column: t.postId },
      hiringPosts,
    ),
    sameSchool(
      'hiring_post_classes_class_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    sameSchool(
      'hiring_post_classes_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);

/**
 * A convocation of one aspirant for one post: sent by e-mail by the worker (`mail_status`), with
 * a deadline; the answer the office records once (accepted or refused). An acceptance points at
 * the account, the contract and its protocol entry. Withdrawn with a reason, never deleted.
 */
export const hiringConvocations = pgTable(
  'hiring_convocations',
  {
    ...tenantColumns(),
    postId: text('post_id').notNull(),
    entryId: text('entry_id').notNull(),
    respondBy: timestamp('respond_by', { withTimezone: true }).notNull(),
    convokedBy: text('convoked_by')
      .notNull()
      .references(() => users.id),
    mailStatus: text('mail_status').notNull().default('pending'),
    mailAttempts: smallint('mail_attempts').notNull().default(0),
    mailSentAt: timestamp('mail_sent_at', { withTimezone: true }),
    answer: text('answer'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    answeredBy: text('answered_by').references(() => users.id),
    answerNote: text('answer_note'),
    userId: text('user_id').references(() => users.id),
    contractId: text('contract_id'),
    protocolEntryId: text('protocol_entry_id'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('hiring_convocations', t),
    unique('hiring_convocations_unique').on(t.postId, t.entryId),
    index('hiring_convocations_mail_idx').on(t.mailStatus).where(sql`${t.mailStatus} = 'pending'`),
    sameSchool(
      'hiring_convocations_post_fk',
      { schoolId: t.schoolId, column: t.postId },
      hiringPosts,
    ),
    sameSchool(
      'hiring_convocations_entry_fk',
      { schoolId: t.schoolId, column: t.entryId },
      hiringRankingEntries,
    ),
    sameSchool(
      'hiring_convocations_contract_fk',
      { schoolId: t.schoolId, column: t.contractId },
      staffContracts,
    ),
    sameSchool(
      'hiring_convocations_protocol_fk',
      { schoolId: t.schoolId, column: t.protocolEntryId },
      protocolEntries,
    ),
    check('hiring_convocations_mail_check', sql`${t.mailStatus} in ('pending', 'sent', 'failed')`),
    check(
      'hiring_convocations_answer_check',
      sql`(${t.answer} is null and ${t.answeredAt} is null) or (${t.answer} in ('accepted', 'refused') and ${t.answeredAt} is not null)`,
    ),
  ],
);
