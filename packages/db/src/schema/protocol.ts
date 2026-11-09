import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { attachments } from './attachments';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { communications } from './communications';
import { protocolDirectionEnum } from './enums';
import { users } from './users';

/**
 * The titolario (piano di classificazione) of the school: hierarchical codes («I», «I.3») with
 * their titles. A class is never edited nor deleted: retired by cancellation, it stays for the
 * entries that cite it.
 */
export const protocolClasses = pgTable(
  'protocol_classes',
  {
    ...tenantColumns(),
    code: text('code').notNull(),
    title: text('title').notNull(),
    parentId: text('parent_id'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('protocol_classes', t),
    uniqueIndex('protocol_classes_code_unique')
      .on(t.schoolId, t.code)
      .where(sql`${t.cancelledAt} is null`),
    check('protocol_classes_code_check', sql`${t.code} ~ '^[IVXLC]+(\\.[1-9][0-9]{0,2}){0,3}$'`),
    check('protocol_classes_title_check', sql`btrim(${t.title}) <> ''`),
    check('protocol_classes_parent_check', sql`(${t.parentId} is null) = (${t.code} !~ '\\.')`),
    sameSchool('protocol_classes_parent_fk', { schoolId: t.schoolId, column: t.parentId }, t),
  ],
);

/**
 * An emergency register (DPR 445/2000, art. 63): authorised by the responsible of the protocol
 * service when the system cannot be used, with the cause and the start of the interruption; the
 * end is written when it closes. Numbered per school and year. It keeps the prefix and numbering
 * of the school when it was opened. One open at a time.
 */
export const protocolEmergencyRegisters = pgTable(
  'protocol_emergency_registers',
  {
    ...tenantColumns(),
    year: smallint('year').notNull(),
    number: integer('number').notNull(),
    prefix: text('prefix').notNull(),
    numbering: text('numbering').notNull(),
    reason: text('reason').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedBy: text('closed_by').references(() => users.id),
  },
  (t) => [
    tenantKey('protocol_emergency_registers', t),
    uniqueIndex('protocol_emergency_registers_number_unique').on(t.schoolId, t.year, t.number),
    uniqueIndex('protocol_emergency_registers_open_unique')
      .on(t.schoolId)
      .where(sql`${t.closedAt} is null`),
    check('protocol_emergency_registers_number_check', sql`${t.number} > 0`),
    check(
      'protocol_emergency_registers_year_check',
      sql`${t.year} = extract(year from ${t.startedAt} at time zone 'Europe/Rome')`,
    ),
    check(
      'protocol_emergency_registers_prefix_check',
      sql`${t.prefix} ~ '^[A-Z][A-Z0-9]{0,5}$' and ${t.numbering} in ('year', 'register')`,
    ),
    check('protocol_emergency_registers_reason_check', sql`btrim(${t.reason}) <> ''`),
    check(
      'protocol_emergency_registers_closed_check',
      sql`(${t.closedAt} is null and ${t.closedBy} is null and ${t.endedAt} is null) or (${t.closedAt} is not null and ${t.closedBy} is not null and ${t.endedAt} >= ${t.startedAt})`,
    ),
  ],
);

/**
 * A document registered in an emergency register: its own number (art. 63, c. 3), the date and
 * time written there, the same data as an ordinary entry. Never changed; when the register closes
 * it is carried into the ordinary register, which keeps the link (`protocol_entries`).
 */
export const protocolEmergencyEntries = pgTable(
  'protocol_emergency_entries',
  {
    ...tenantColumns(),
    registerId: text('register_id').notNull(),
    year: smallint('year').notNull(),
    number: integer('number').notNull(),
    registeredAt: timestamp('registered_at', { withTimezone: true }).notNull(),
    registeredBy: text('registered_by')
      .notNull()
      .references(() => users.id),
    direction: protocolDirectionEnum('direction').notNull(),
    correspondent: text('correspondent').notNull(),
    subject: text('subject').notNull(),
    classId: text('class_id').notNull(),
    senderReference: text('sender_reference'),
    senderDate: date('sender_date'),
    documentSha256: text('document_sha256'),
  },
  (t) => [
    tenantKey('protocol_emergency_entries', t),
    uniqueIndex('protocol_emergency_entries_number_unique').on(t.registerId, t.number),
    index('protocol_emergency_entries_year_idx').on(t.schoolId, t.year),
    check('protocol_emergency_entries_number_check', sql`${t.number} > 0`),
    check('protocol_emergency_entries_correspondent_check', sql`btrim(${t.correspondent}) <> ''`),
    check('protocol_emergency_entries_subject_check', sql`btrim(${t.subject}) <> ''`),
    check(
      'protocol_emergency_entries_sender_check',
      sql`${t.direction} = 'incoming' or (${t.senderReference} is null and ${t.senderDate} is null)`,
    ),
    check(
      'protocol_emergency_entries_sha256_check',
      sql`${t.documentSha256} is null or ${t.documentSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    sameSchool(
      'protocol_emergency_entries_register_fk',
      { schoolId: t.schoolId, column: t.registerId },
      protocolEmergencyRegisters,
    ),
    sameSchool(
      'protocol_emergency_entries_class_fk',
      { schoolId: t.schoolId, column: t.classId },
      protocolClasses,
    ),
  ],
);

/**
 * An entry of the protocol register (DPR 445/2000, art. 53): number of the calendar year, gapless
 * and unique per school, date and time, correspondent, subject, classification, fingerprint of
 * the document. Never changed: annulled once with reason, author and authorisation, keeping the
 * number.
 */
export const protocolEntries = pgTable(
  'protocol_entries',
  {
    ...tenantColumns(),
    year: smallint('year').notNull(),
    number: integer('number').notNull(),
    registeredAt: timestamp('registered_at', { withTimezone: true }).notNull(),
    registeredBy: text('registered_by')
      .notNull()
      .references(() => users.id),
    direction: protocolDirectionEnum('direction').notNull(),
    correspondent: text('correspondent').notNull(),
    subject: text('subject').notNull(),
    classId: text('class_id').notNull(),
    senderReference: text('sender_reference'),
    senderDate: date('sender_date'),
    documentSha256: text('document_sha256'),
    documentAttachmentId: text('document_attachment_id'),
    circularId: text('circular_id'),
    // A reserved entry (registrazione riservata): its number stays in the register for everyone,
    // its content only for the principal, the DSGA, who registered it and who is named here.
    reserved: boolean('reserved').notNull().default(false),
    reservedFor: text('reserved_for').array().notNull().default(sql`'{}'`),
    // The codes of the segnatura (PROT-7) the school had at registration: the stamp of an entry
    // never changes when the school later corrects its codes. Null for an entry registered before
    // the school wrote them (it has no segnatura).
    segnaturaIpaCode: text('segnatura_ipa_code'),
    segnaturaAooCode: text('segnatura_aoo_code'),
    segnaturaRegisterCode: text('segnatura_register_code'),
    ...cancellationColumns(),
    cancellationAuthorization: text('cancellation_authorization'),
    // Carried from the emergency register when it closed (art. 63, c. 5): the link both ways.
    emergencyEntryId: text('emergency_entry_id'),
  },
  (t) => [
    tenantKey('protocol_entries', t),
    uniqueIndex('protocol_entries_number_unique').on(t.schoolId, t.year, t.number),
    uniqueIndex('protocol_entries_emergency_unique')
      .on(t.emergencyEntryId)
      .where(sql`${t.emergencyEntryId} is not null`),
    sameSchool(
      'protocol_entries_emergency_fk',
      { schoolId: t.schoolId, column: t.emergencyEntryId },
      protocolEmergencyEntries,
    ),
    index('protocol_entries_registered_at_idx').on(t.registeredAt),
    check('protocol_entries_number_check', sql`${t.number} > 0`),
    check(
      'protocol_entries_year_check',
      sql`${t.year} = extract(year from ${t.registeredAt} at time zone 'Europe/Rome')`,
    ),
    check(
      'protocol_entries_segnatura_check',
      sql`(${t.segnaturaIpaCode} is null and ${t.segnaturaAooCode} is null and ${t.segnaturaRegisterCode} is null) or (${t.segnaturaIpaCode} is not null and ${t.segnaturaAooCode} is not null and ${t.segnaturaRegisterCode} is not null and ${t.segnaturaIpaCode} ~ '^[a-z0-9_]{2,40}$' and ${t.segnaturaAooCode} ~ '^[A-Z0-9_]{1,40}$' and ${t.segnaturaRegisterCode} ~ '^[A-Z0-9_]{1,40}$')`,
    ),
    check('protocol_entries_correspondent_check', sql`btrim(${t.correspondent}) <> ''`),
    check('protocol_entries_subject_check', sql`btrim(${t.subject}) <> ''`),
    check(
      'protocol_entries_sender_check',
      sql`${t.direction} = 'incoming' or (${t.senderReference} is null and ${t.senderDate} is null)`,
    ),
    check(
      'protocol_entries_sha256_check',
      sql`${t.documentSha256} is null or ${t.documentSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      'protocol_entries_attachment_check',
      sql`${t.documentAttachmentId} is null or ${t.documentSha256} is not null`,
    ),
    check(
      'protocol_entries_authorization_check',
      sql`(${t.cancelledAt} is null and ${t.cancellationAuthorization} is null) or (${t.cancelledAt} is not null and ${t.cancellationAuthorization} is not null and btrim(${t.cancellationAuthorization}) <> '')`,
    ),
    sameSchool(
      'protocol_entries_class_fk',
      { schoolId: t.schoolId, column: t.classId },
      protocolClasses,
    ),
    sameSchool(
      'protocol_entries_attachment_fk',
      { schoolId: t.schoolId, column: t.documentAttachmentId },
      attachments,
    ),
    sameSchool(
      'protocol_entries_circular_fk',
      { schoolId: t.schoolId, column: t.circularId },
      communications,
    ),
  ],
);

/**
 * A fascicolo: the documents of one matter, in one class of the titolario, numbered per class and
 * year («VII.4/2026/3»). Opened, then closed; entries are added to it, never removed (a link is
 * annulled with a reason).
 */
export const protocolFiles = pgTable(
  'protocol_files',
  {
    ...tenantColumns(),
    classId: text('class_id').notNull(),
    year: smallint('year').notNull(),
    number: integer('number').notNull(),
    subject: text('subject').notNull(),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedBy: text('closed_by').references(() => users.id),
    // The personal file of a member of the personnel (fascicolo personale): one per person.
    staffUserId: text('staff_user_id').references(() => users.id),
  },
  (t) => [
    tenantKey('protocol_files', t),
    uniqueIndex('protocol_files_staff_user_unique')
      .on(t.schoolId, t.staffUserId)
      .where(sql`${t.staffUserId} is not null`),
    uniqueIndex('protocol_files_number_unique').on(t.schoolId, t.classId, t.year, t.number),
    check('protocol_files_number_check', sql`${t.number} > 0`),
    check('protocol_files_subject_check', sql`btrim(${t.subject}) <> ''`),
    check('protocol_files_closed_check', sql`(${t.closedAt} is null) = (${t.closedBy} is null)`),
    sameSchool(
      'protocol_files_class_fk',
      { schoolId: t.schoolId, column: t.classId },
      protocolClasses,
    ),
  ],
);

/** An entry filed in a fascicolo. */
export const protocolFileEntries = pgTable(
  'protocol_file_entries',
  {
    ...tenantColumns(),
    fileId: text('file_id').notNull(),
    entryId: text('entry_id').notNull(),
    addedBy: text('added_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('protocol_file_entries', t),
    uniqueIndex('protocol_file_entries_unique')
      .on(t.fileId, t.entryId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'protocol_file_entries_file_fk',
      { schoolId: t.schoolId, column: t.fileId },
      protocolFiles,
    ),
    sameSchool(
      'protocol_file_entries_entry_fk',
      { schoolId: t.schoolId, column: t.entryId },
      protocolEntries,
    ),
  ],
);

/**
 * The daily register of protocol sent to preservation (PROT-1, DPCM 3 dicembre 2013, art. 7):
 * one row per school and day, with the fingerprint of the CSV sent, the channel (the driver of
 * the conservatore, or `manual` when the office delivered it by hand) and the outcome. A refused
 * delivery stays `failed` and is sent again on the same row; every attempt is in audit_log. Never
 * deleted; the app may update only the outcome columns, and the API refuses to touch a `sent` one.
 */
export const protocolPreservations = pgTable(
  'protocol_preservations',
  {
    ...tenantColumns(),
    date: date('date').notNull(),
    status: text('status').notNull().default('pending'),
    sha256: text('sha256').notNull(),
    entryCount: integer('entry_count').notNull(),
    channel: text('channel').notNull(),
    packageId: text('package_id'),
    failureReason: text('failure_reason'),
    attempts: integer('attempts').notNull().default(0),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    requestedBy: text('requested_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('protocol_preservations', t),
    uniqueIndex('protocol_preservations_date_unique').on(t.schoolId, t.date),
    check('protocol_preservations_status_check', sql`${t.status} in ('pending', 'sent', 'failed')`),
    check('protocol_preservations_sha256_check', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('protocol_preservations_count_check', sql`${t.entryCount} >= 0 and ${t.attempts} >= 0`),
    check('protocol_preservations_channel_check', sql`btrim(${t.channel}) <> ''`),
    check(
      'protocol_preservations_sent_check',
      sql`(${t.status} = 'sent') = (${t.sentAt} is not null and ${t.packageId} is not null)`,
    ),
    check(
      'protocol_preservations_failed_check',
      sql`(${t.status} = 'failed') = (${t.failureReason} is not null)`,
    ),
  ],
);
