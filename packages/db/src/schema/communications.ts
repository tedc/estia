import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import {
  cancellationColumns,
  paperRecordColumns,
  sameSchool,
  tenantColumns,
  tenantKey,
} from './columns';
import { consentForms } from './consents';
import {
  adhesionChoiceEnum,
  adhesionKindEnum,
  communicationScopeEnum,
  communicationStatusEnum,
} from './enums';
import { campuses, classGroups, schoolYears } from './structure';
import { users } from './users';

/**
 * A communication or circular (comunicazione, circolare). Published once, never edited; it can
 * be withdrawn (cancelled) with a reason. `audience` keeps the selection as the author made it
 * (roles, or which people of the class); the resolved people are in `communication_recipients`.
 *
 * A numbered circular starts as a draft of the office (`status = 'draft'`, no recipients) and is
 * signed and published once by the principal, who gets the next number of the school year. A
 * draft's text is not edited either: it is discarded (cancelled) and drafted again.
 */
export const communications = pgTable(
  'communications',
  {
    ...tenantColumns(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    // The author's name when the act was written (SEC-6): set by the database at insert, never
    // changed; a later change of the name does not rewrite what was sent.
    authorName: text('author_name'),
    scope: communicationScopeEnum('scope').notNull(),
    classGroupId: text('class_group_id'),
    audience: jsonb('audience').notNull().default({}),
    title: text('title').notNull(),
    body: text('body').notNull(),
    // A form the recipients answer (accept or refuse), beyond acknowledging it.
    consentFormId: text('consent_form_id'),
    campusId: text('campus_id'),
    // Plain communications are published when written; circulars go through a draft.
    status: communicationStatusEnum('status').notNull().default('published'),
    // Circolare n. `number` of `school_year_id`: gapless, assigned when publishing.
    schoolYearId: text('school_year_id'),
    number: integer('number'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    // Who signed and published it (the principal, or who acts for them).
    publishedBy: text('published_by').references(() => users.id),
    // Presa visione due by this day (included).
    ackDueOn: date('ack_due_on'),
    // An adhesion asked of the recipients (a strike, a union assembly), answered by this day.
    adhesionKind: adhesionKindEnum('adhesion_kind'),
    adhesionDueOn: date('adhesion_due_on'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('communications', t),
    sameSchool(
      'communications_consent_form_fk',
      { schoolId: t.schoolId, column: t.consentFormId },
      consentForms,
    ),
    check(
      'communications_class_check',
      sql`(${t.scope} = 'class' and ${t.classGroupId} is not null) or (${t.scope} <> 'class' and ${t.classGroupId} is null)`,
    ),
    sameSchool(
      'communications_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    // `scope::text`: the enum value is added in the same migration and cannot be used as such.
    check(
      'communications_campus_check',
      sql`(${t.scope}::text = 'campus') = (${t.campusId} is not null)`,
    ),
    sameSchool('communications_campus_fk', { schoolId: t.schoolId, column: t.campusId }, campuses),
    sameSchool(
      'communications_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    check(
      'communications_number_check',
      sql`${t.number} is null or (${t.number} > 0 and ${t.status} = 'published' and ${t.schoolYearId} is not null and ${t.publishedAt} is not null and ${t.publishedBy} is not null)`,
    ),
    check(
      'communications_draft_check',
      sql`${t.status} = 'published' or (${t.publishedAt} is null and ${t.publishedBy} is null)`,
    ),
    check(
      'communications_adhesion_check',
      sql`${t.adhesionDueOn} is null or ${t.adhesionKind} is not null`,
    ),
    uniqueIndex('communications_number_unique').on(t.schoolId, t.schoolYearId, t.number),
  ],
);

/** One person who has to read a communication, and when they acknowledged it (presa visione). */
export const communicationRecipients = pgTable(
  'communication_recipients',
  {
    schoolId: tenantColumns().schoolId,
    communicationId: text('communication_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.communicationId, t.userId] }),
    index('communication_recipients_user_idx').on(t.userId),
    sameSchool(
      'communication_recipients_communication_fk',
      { schoolId: t.schoolId, column: t.communicationId },
      communications,
    ),
  ],
);

/**
 * An answer to the adhesion a circular asks for (for a strike: aderisco, non aderisco, non ho
 * ancora deciso). Only a recipient answers; answers are added, never edited: the latest counts.
 * An answer collected on the paper sheet is added by the office (HYB-3): `recorded_by` is who
 * recorded it; null = given by the recipient in the register.
 */
export const communicationAdhesions = pgTable(
  'communication_adhesions',
  {
    ...tenantColumns(),
    communicationId: text('communication_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    choice: adhesionChoiceEnum('choice').notNull(),
    recordedBy: text('recorded_by').references(() => users.id),
  },
  (t) => [
    tenantKey('communication_adhesions', t),
    index('communication_adhesions_communication_idx').on(t.communicationId),
    sameSchool(
      'communication_adhesions_communication_fk',
      { schoolId: t.schoolId, column: t.communicationId },
      communications,
    ),
    foreignKey({
      name: 'communication_adhesions_recipient_fk',
      columns: [t.communicationId, t.userId],
      foreignColumns: [communicationRecipients.communicationId, communicationRecipients.userId],
    }),
  ],
);

/**
 * «Firmato sul foglio» (HYB-3): the office records that a recipient signed the paper sheet of a
 * circular (in the staff room, at the front desk), so the presa visione counts where the school
 * takes paper. An act: cancelled with a reason, never deleted; one standing record per recipient.
 * A paper record of HYB-1 (`paperRecordColumns`), about a recipient of a communication.
 */
export const communicationPaperReads = pgTable(
  'communication_paper_reads',
  {
    ...tenantColumns(),
    communicationId: text('communication_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('communication_paper_reads', t),
    uniqueIndex('communication_paper_reads_standing_unique')
      .on(t.schoolId, t.communicationId, t.userId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'communication_paper_reads_communication_fk',
      { schoolId: t.schoolId, column: t.communicationId },
      communications,
    ),
    foreignKey({
      name: 'communication_paper_reads_recipient_fk',
      columns: [t.communicationId, t.userId],
      foreignColumns: [communicationRecipients.communicationId, communicationRecipients.userId],
    }),
  ],
);
