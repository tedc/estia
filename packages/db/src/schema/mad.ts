import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { employmentKindEnum } from './enums';
import { protocolEntries } from './protocol';
import { users } from './users';

/**
 * A messa a disposizione (PERS-10): an offer to work at the school from its public form, by
 * someone without an account. Written by the form, confirmed by the link of an e-mail (then
 * protocolled, reserved), kept until `retain_until` (the school's months), then its personal data
 * are erased: the row and its protocol entry stay, with the posts only. The office may annul one
 * with a reason (spam, a mistake), never delete it. Only hashes of the keys are stored.
 */
export const madApplications = pgTable(
  'mad_applications',
  {
    ...tenantColumns(),
    familyName: text('family_name').notNull(),
    givenName: text('given_name').notNull(),
    taxCode: text('tax_code').notNull(),
    birthDate: date('birth_date'),
    email: text('email').notNull(),
    phone: text('phone'),
    // Classi di concorso or ATA profiles, as the graduatorie write them («A-12», «ADSS», «CS»).
    posts: text('posts').array().notNull(),
    qualifications: text('qualifications').notNull(),
    experience: text('experience'),
    // The texts the person accepted, as they were: the school may change them later.
    declarationText: text('declaration_text').notNull(),
    privacyNoticeText: text('privacy_notice_text').notNull(),
    // The key the browser keeps to attach the curriculum, and the deadline to confirm.
    uploadKeyHash: text('upload_key_hash').notNull(),
    confirmBy: timestamp('confirm_by', { withTimezone: true }).notNull(),
    // Made by the worker when it sends the e-mail; kept after the confirmation, so that a second
    // click on the link shows the same receipt.
    confirmTokenHash: text('confirm_token_hash'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    protocolEntryId: text('protocol_entry_id'),
    retainUntil: date('retain_until'),
    // A later confirmed offer of the same codice fiscale replaces this one.
    supersededAt: timestamp('superseded_at', { withTimezone: true }),
    // The curriculum: bytes in the storage under a key made here, never from a name typed.
    cvFilename: text('cv_filename'),
    cvContentType: text('cv_content_type'),
    cvSizeBytes: integer('cv_size_bytes'),
    cvSha256: text('cv_sha256'),
    cvStorageKey: text('cv_storage_key'),
    erasedAt: timestamp('erased_at', { withTimezone: true }),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('mad_applications', t),
    sameSchool(
      'mad_applications_protocol_fk',
      { schoolId: t.schoolId, column: t.protocolEntryId },
      protocolEntries,
    ),
    index('mad_applications_tax_code_idx').on(t.taxCode),
    index('mad_applications_posts_idx').using('gin', t.posts),
    check(
      'mad_applications_confirmed_check',
      sql`(${t.confirmedAt} is null) = (${t.protocolEntryId} is null) and (${t.confirmedAt} is null) = (${t.retainUntil} is null)`,
    ),
    check(
      'mad_applications_person_check',
      sql`${t.erasedAt} is not null or (btrim(${t.familyName}) <> '' and btrim(${t.givenName}) <> '' and ${t.taxCode} <> '' and ${t.email} <> '')`,
    ),
    check('mad_applications_posts_check', sql`cardinality(${t.posts}) between 1 and 20`),
    check(
      'mad_applications_cv_check',
      sql`(${t.cvStorageKey} is null) = (${t.cvSha256} is null) and (${t.cvSha256} is null or ${t.cvSha256} ~ '^[0-9a-f]{64}$')`,
    ),
  ],
);

/**
 * A convocation of an offer for a post (PERS-10), when the graduatoria is exhausted: the worker
 * e-mails the post and the deadline; the office records the answer once. Withdrawn with a reason,
 * never deleted.
 */
export const madConvocations = pgTable(
  'mad_convocations',
  {
    ...tenantColumns(),
    applicationId: text('application_id').notNull(),
    post: text('post').notNull(),
    employmentKind: employmentKindEnum('employment_kind').notNull(),
    weeklyMinutes: smallint('weekly_minutes').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    respondBy: timestamp('respond_by', { withTimezone: true }).notNull(),
    convokedBy: text('convoked_by')
      .notNull()
      .references(() => users.id),
    answer: text('answer'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    answeredBy: text('answered_by').references(() => users.id),
    answerNote: text('answer_note'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('mad_convocations', t),
    sameSchool(
      'mad_convocations_application_fk',
      { schoolId: t.schoolId, column: t.applicationId },
      madApplications,
    ),
    index('mad_convocations_application_idx').on(t.applicationId),
    check('mad_convocations_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check('mad_convocations_minutes_check', sql`${t.weeklyMinutes} between 60 and 3000`),
    check(
      'mad_convocations_answer_check',
      sql`(${t.answer} is null and ${t.answeredAt} is null) or (${t.answer} in ('accepted', 'refused') and ${t.answeredAt} is not null)`,
    ),
  ],
);

/**
 * The e-mails of the offers, to people without an account (PERS-10): the link to confirm, the
 * protocol receipt, a convocation. The worker sends them school by school, never twice.
 */
export const madMails = pgTable(
  'mad_mails',
  {
    ...tenantColumns(),
    applicationId: text('application_id').notNull(),
    convocationId: text('convocation_id'),
    kind: text('kind').notNull(),
    status: text('status').notNull().default('pending'),
    attempts: smallint('attempts').notNull().default(0),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [
    tenantKey('mad_mails', t),
    sameSchool(
      'mad_mails_application_fk',
      { schoolId: t.schoolId, column: t.applicationId },
      madApplications,
    ),
    sameSchool(
      'mad_mails_convocation_fk',
      { schoolId: t.schoolId, column: t.convocationId },
      madConvocations,
    ),
    index('mad_mails_pending_idx').on(t.status).where(sql`${t.status} = 'pending'`),
    check(
      'mad_mails_kind_check',
      sql`${t.kind} in ('confirmation', 'receipt', 'convocation', 'tax_code_reused')`,
    ),
    check('mad_mails_status_check', sql`${t.status} in ('pending', 'sent', 'failed')`),
    check(
      'mad_mails_convocation_check',
      sql`(${t.kind} = 'convocation') = (${t.convocationId} is not null)`,
    ),
  ],
);
