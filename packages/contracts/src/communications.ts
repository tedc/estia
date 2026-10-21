import { z } from 'zod';
import { CancellationSchema, idOf } from './common';
import { RoleSchema } from './me';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const COMMUNICATION_SCOPES = ['school', 'class', 'people'] as const;
export const CLASS_AUDIENCES = ['teachers', 'guardians', 'students'] as const;

/** Who receives it; resolved to people when publishing. */
export const AudienceSchema = z.discriminatedUnion('scope', [
  /** Everyone in the school holding one of these roles. */
  z.object({ scope: z.literal('school'), roles: z.array(RoleSchema).min(1) }),
  /** Teachers, guardians (who receive communications) and/or students of one class. */
  z.object({
    scope: z.literal('class'),
    classGroupId: idOf('classGroup'),
    include: z.array(z.enum(CLASS_AUDIENCES)).min(1),
  }),
  /** Named members of the school. */
  z.object({ scope: z.literal('people'), userIds: z.array(idOf('user')).min(1).max(500) }),
]);

export const PublishCommunicationSchema = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(1).max(20000),
  audience: AudienceSchema,
});

export const PublishedCommunicationSchema = z.object({
  id: z.string(),
  recipientCount: z.number(),
});

export const CommunicationSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  scope: z.enum(COMMUNICATION_SCOPES),
  classGroupId: z.string().nullable(),
  publishedAt: z.string(),
  /** When I acknowledged it; null if not yet, or if I am not a recipient. */
  readAt: z.string().nullable(),
  /** A form to accept or refuse (`/consent-forms`), beyond the read receipt. */
  consentFormId: z.string().nullable(),
  cancellation: CancellationSchema,
});

export const ReadReceiptSchema = z.object({ readAt: z.string() });

export const ReceiptsSchema = z.object({
  total: z.number(),
  read: z.number(),
  unread: z.number(),
  /** Unread first, then by name. */
  recipients: z.array(
    z.object({ userId: z.string(), displayName: z.string(), readAt: z.string().nullable() }),
  ),
  /** Where and when it was read aloud in class (class register annotations). */
  readInClass: z.array(
    z.object({
      classEventId: z.string(),
      classGroupId: z.string(),
      date: z.string(),
      fromSlot: z.number().nullable(),
    }),
  ),
});

export type Audience = z.infer<typeof AudienceSchema>;
export type PublishCommunication = z.infer<typeof PublishCommunicationSchema>;
export type PublishedCommunication = z.infer<typeof PublishedCommunicationSchema>;
export type Communication = z.infer<typeof CommunicationSchema>;
export type ReadReceipt = z.infer<typeof ReadReceiptSchema>;
export type Receipts = z.infer<typeof ReceiptsSchema>;
