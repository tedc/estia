import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { staffCertificateFormEnum, staffCertificateKindEnum } from './enums';
import { protocolEntries } from './protocol';
import { staffRequests } from './staff-requests';
import { users } from './users';

/**
 * A certificate of service or a declaration issued to a member of the personnel (PERS-11),
 * registered in the outgoing protocol (reserved to the person). `content` keeps what was printed
 * (periods, text, signer), so the document reads the same however the personal file changes
 * later. A digital act keeps its PDF in the storage with its fingerprint; a paper one is printed
 * again from `content`. Issued once, then only cancelled with a reason.
 */
export const staffCertificates = pgTable(
  'staff_certificates',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    kind: staffCertificateKindEnum('kind').notNull(),
    form: staffCertificateFormEnum('form').notNull(),
    title: text('title').notNull(),
    purpose: text('purpose'),
    content: jsonb('content').$type<Record<string, unknown>>().notNull(),
    // The request of the desk it answers, if any.
    requestId: text('request_id'),
    protocolEntryId: text('protocol_entry_id').notNull(),
    // A digital act: the PDF in the storage (`<school>/<id>`) and its SHA-256.
    storageKey: text('storage_key'),
    documentSha256: text('document_sha256'),
    issuedBy: text('issued_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_certificates', t),
    index('staff_certificates_user_idx').on(t.userId),
    check('staff_certificates_title_check', sql`btrim(${t.title}) <> ''`),
    check('staff_certificates_content_check', sql`jsonb_typeof(${t.content}) = 'object'`),
    check(
      'staff_certificates_form_check',
      sql`(${t.form} = 'digital' and ${t.storageKey} is not null and ${t.documentSha256} ~ '^[0-9a-f]{64}$') or (${t.form} = 'paper' and ${t.storageKey} is null and ${t.documentSha256} is null)`,
    ),
    sameSchool(
      'staff_certificates_protocol_fk',
      { schoolId: t.schoolId, column: t.protocolEntryId },
      protocolEntries,
    ),
    sameSchool(
      'staff_certificates_request_fk',
      { schoolId: t.schoolId, column: t.requestId },
      staffRequests,
    ),
  ],
);
