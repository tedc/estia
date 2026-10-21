import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { consentForms } from './consents';
import { communicationScopeEnum } from './enums';
import { classGroups } from './structure';
import { users } from './users';

/**
 * A communication or circular (comunicazione, circolare). Published once, never edited; it can
 * be withdrawn (cancelled) with a reason. `audience` keeps the selection as the author made it
 * (roles, or which people of the class); the resolved people are in `communication_recipients`.
 */
export const communications = pgTable(
  'communications',
  {
    ...tenantColumns(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    scope: communicationScopeEnum('scope').notNull(),
    classGroupId: text('class_group_id'),
    audience: jsonb('audience').notNull().default({}),
    title: text('title').notNull(),
    body: text('body').notNull(),
    // A form the recipients answer (accept or refuse), beyond acknowledging it.
    consentFormId: text('consent_form_id'),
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
