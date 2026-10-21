import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { RoleSchema } from './me';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const COMMUNICATION_SCOPES = ['school', 'class', 'people', 'campus'] as const;
export const CLASS_AUDIENCES = ['teachers', 'guardians', 'students'] as const;
/** A plesso also has its personnel: the members assigned to it (ATA staff above all). */
export const CAMPUS_AUDIENCES = [...CLASS_AUDIENCES, 'staff'] as const;
export const COMMUNICATION_STATUSES = ['draft', 'published'] as const;
export const ADHESION_KINDS = ['strike', 'union_assembly', 'other'] as const;
export const ADHESION_CHOICES = ['join', 'not_join', 'undecided'] as const;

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
  /** A plesso: the teachers, guardians and/or students of its classes, and/or its personnel. */
  z.object({
    scope: z.literal('campus'),
    campusId: idOf('campus'),
    include: z.array(z.enum(CAMPUS_AUDIENCES)).min(1),
  }),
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
  /** The plesso, for `campus` scope. */
  campusId: z.string().nullable(),
  /** Circolare n. `number` of the school year; null for a plain communication. */
  number: z.number().nullable(),
  schoolYearId: z.string().nullable(),
  /** Who signed and published the circular. */
  publishedBy: z.string().nullable(),
  /** Presa visione due by this day. */
  ackDueOn: z.string().nullable(),
  /** The adhesion asked for, with the allowed choices and my latest answer. */
  adhesion: z
    .object({
      kind: z.enum(ADHESION_KINDS),
      choices: z.array(z.enum(ADHESION_CHOICES)),
      dueOn: z.string().nullable(),
      myChoice: z.enum(ADHESION_CHOICES).nullable(),
    })
    .nullable(),
});

export const ReadReceiptSchema = z.object({ readAt: z.string() });

/** A page of my communications, newest first; pass `nextCursor` back as `cursor`. */
export const CommunicationPageSchema = z.object({
  items: z.array(CommunicationSchema),
  nextCursor: z.string().nullable(),
});
export const PageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});

export const ReceiptsSchema = z.object({
  total: z.number(),
  read: z.number(),
  unread: z.number(),
  /** Unread first, then by name. */
  recipients: z.array(
    z.object({ userId: z.string(), displayName: z.string(), readAt: z.string().nullable() }),
  ),
  /** Presa visione due by this day, and whether it has passed. */
  ackDueOn: z.string().nullable(),
  pastDue: z.boolean(),
  /** Who has not acknowledged yet, by name. */
  missing: z.array(z.object({ userId: z.string(), displayName: z.string() })),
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

// ── Circulars: drafted by the office, signed and published (and numbered) by the principal ──

export const AdhesionRequestSchema = z.object({
  kind: z.enum(ADHESION_KINDS),
  /** Answers accepted until this day; a strike defaults to four days from publication. */
  dueOn: DateSchema.optional(),
});

export const DraftCircularSchema = PublishCommunicationSchema.extend({
  /** Presa visione due by this day (staff included). */
  ackDueOn: DateSchema.optional(),
  adhesion: AdhesionRequestSchema.optional(),
});

/** Signing and publishing; the principal may set or move the deadlines of the draft. */
export const PublishCircularSchema = z.object({
  ackDueOn: DateSchema.optional(),
  adhesionDueOn: DateSchema.optional(),
});

export const PublishedCircularSchema = z.object({
  id: z.string(),
  number: z.number(),
  schoolYearId: z.string(),
  recipientCount: z.number(),
  /** The protocol number the signature registered it with, «0000012/2026». */
  protocolSignature: z.string().optional(),
});

export const CircularDraftSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  audience: AudienceSchema,
  ackDueOn: z.string().nullable(),
  adhesion: z.object({ kind: z.enum(ADHESION_KINDS), dueOn: z.string().nullable() }).nullable(),
  createdAt: z.string(),
  cancellation: CancellationSchema,
});

export const AnswerAdhesionSchema = z.object({ choice: z.enum(ADHESION_CHOICES) });

export const AdhesionReceiptSchema = z.object({
  choice: z.enum(ADHESION_CHOICES),
  answeredAt: z.string(),
});

export const AdhesionsSchema = z.object({
  kind: z.enum(ADHESION_KINDS),
  dueOn: z.string().nullable(),
  closed: z.boolean(),
  summary: z.object({
    join: z.number(),
    notJoin: z.number(),
    undecided: z.number(),
    noAnswer: z.number(),
  }),
  /** Each recipient's latest answer; no answer first, then by name. */
  recipients: z.array(
    z.object({
      userId: z.string(),
      displayName: z.string(),
      choice: z.enum(ADHESION_CHOICES).nullable(),
      answeredAt: z.string().nullable(),
    }),
  ),
});

/** After a strike circular: tell the families of the classes touched which hours are not guaranteed. */
export const StrikeNoticeRequestSchema = z.object({ date: DateSchema });
export const StrikeNoticesSchema = z.object({
  date: z.string(),
  notices: z.array(
    z.object({
      classGroupId: z.string(),
      communicationId: z.string(),
      slots: z.array(z.number()),
      recipientCount: z.number(),
    }),
  ),
});

export const RemindedSchema = z.object({ notified: z.number() });

export type Audience = z.infer<typeof AudienceSchema>;
export type PublishCommunication = z.infer<typeof PublishCommunicationSchema>;
export type PublishedCommunication = z.infer<typeof PublishedCommunicationSchema>;
export type Communication = z.infer<typeof CommunicationSchema>;
export type CommunicationPage = z.infer<typeof CommunicationPageSchema>;
export type PageQuery = z.infer<typeof PageQuerySchema>;
export type ReadReceipt = z.infer<typeof ReadReceiptSchema>;
export type Receipts = z.infer<typeof ReceiptsSchema>;
export type DraftCircular = z.infer<typeof DraftCircularSchema>;
export type PublishCircular = z.infer<typeof PublishCircularSchema>;
export type PublishedCircular = z.infer<typeof PublishedCircularSchema>;
export type CircularDraft = z.infer<typeof CircularDraftSchema>;
export type AnswerAdhesion = z.infer<typeof AnswerAdhesionSchema>;
export type AdhesionReceipt = z.infer<typeof AdhesionReceiptSchema>;
export type Adhesions = z.infer<typeof AdhesionsSchema>;
export type Reminded = z.infer<typeof RemindedSchema>;
export type StrikeNoticeRequest = z.infer<typeof StrikeNoticeRequestSchema>;
export type StrikeNotices = z.infer<typeof StrikeNoticesSchema>;
