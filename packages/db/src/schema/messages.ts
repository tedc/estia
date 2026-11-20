import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { users } from './users';

/**
 * A conversation between one member of staff and the family of a student (or the student of
 * age). Who else may read it is decided by the guardianship rules at each request.
 */
export const conversations = pgTable(
  'conversations',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    staffId: text('staff_id')
      .notNull()
      .references(() => users.id),
    subject: text('subject').notNull(),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('conversations', t),
    index('conversations_student_idx').on(t.studentId),
    index('conversations_staff_idx').on(t.staffId),
    check('conversations_subject_check', sql`btrim(${t.subject}) <> ''`),
    sameSchool('conversations_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
  ],
);

/** A message: written once, never edited or deleted. */
export const messages = pgTable(
  'messages',
  {
    ...tenantColumns(),
    conversationId: text('conversation_id').notNull(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    // The author's name when the message was sent (SEC-6): set by the database at insert, never
    // changed; a later change of the name does not rewrite what was sent.
    authorName: text('author_name'),
    body: text('body').notNull(),
  },
  (t) => [
    tenantKey('messages', t),
    index('messages_conversation_idx').on(t.conversationId),
    check('messages_body_check', sql`btrim(${t.body}) <> ''`),
    sameSchool(
      'messages_conversation_fk',
      { schoolId: t.schoolId, column: t.conversationId },
      conversations,
    ),
  ],
);

/** The read receipt of a message by one reader (presa visione), written once. */
export const messageReads = pgTable(
  'message_reads',
  {
    schoolId: tenantColumns().schoolId,
    messageId: text('message_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.messageId, t.userId] }),
    sameSchool('message_reads_message_fk', { schoolId: t.schoolId, column: t.messageId }, messages),
  ],
);

/** A message reported to the presidenza, and when it was handled. */
export const messageReports = pgTable(
  'message_reports',
  {
    ...tenantColumns(),
    messageId: text('message_id').notNull(),
    reportedBy: text('reported_by')
      .notNull()
      .references(() => users.id),
    reason: text('reason').notNull(),
    handledAt: timestamp('handled_at', { withTimezone: true }),
    handledBy: text('handled_by').references(() => users.id),
    outcome: text('outcome'),
  },
  (t) => [
    tenantKey('message_reports', t),
    check('message_reports_reason_check', sql`btrim(${t.reason}) <> ''`),
    check(
      'message_reports_handled_check',
      sql`(${t.handledAt} is null and ${t.handledBy} is null and ${t.outcome} is null) or (${t.handledAt} is not null and ${t.handledBy} is not null and ${t.outcome} is not null)`,
    ),
    sameSchool(
      'message_reports_message_fk',
      { schoolId: t.schoolId, column: t.messageId },
      messages,
    ),
  ],
);
