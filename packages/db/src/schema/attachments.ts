import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, unique } from 'drizzle-orm/pg-core';
import { cancellationColumns, tenantColumns, tenantKey } from './columns';
import { attachmentOwnerKindEnum } from './enums';
import { users } from './users';

/**
 * A file attached to an act (a communication, homework, a form, a PEI/PDP, minutes). The bytes
 * live in the storage under a key the server made; who may read it is who may read the act. Never
 * deleted: withdrawn by cancellation.
 */
export const attachments = pgTable(
  'attachments',
  {
    ...tenantColumns(),
    ownerKind: attachmentOwnerKindEnum('owner_kind').notNull(),
    ownerId: text('owner_id').notNull(),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    storageKey: text('storage_key').notNull(),
    uploadedBy: text('uploaded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('attachments', t),
    unique('attachments_storage_key_unique').on(t.storageKey),
    index('attachments_owner_idx').on(t.ownerKind, t.ownerId),
    check('attachments_size_check', sql`${t.sizeBytes} > 0`),
    check('attachments_sha256_check', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('attachments_key_check', sql`${t.storageKey} ~ '^[a-z0-9_/]+$'`),
  ],
);
