import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { RoleSchema } from './me';
import { ActChannelSchema, PaperRecordSchema } from './paper-or-register';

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
  /**
   * When the office recorded that I signed the paper sheet of the circular (HYB-3); null if
   * not, or if I am not a recipient. Absent from older servers.
   */
  readOnPaperAt: z.string().nullable().optional(),
  /**
   * Whether the register asks me for the presa visione: I am a recipient, I have not given it
   * yet, and the school takes it in the register (a circular taken only on paper: false).
   */
  askRead: z.boolean().optional(),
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
      /** Whether I declare it in the register; false: the school collects it on paper (HYB-3). */
      inRegister: z.boolean().optional(),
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
  /** Acknowledged, in the register or on the paper sheet (HYB-3). */
  read: z.number(),
  unread: z.number(),
  /** Of `read`, in the register and on paper (HYB-3). */
  readInRegister: z.number(),
  readOnPaper: z.number(),
  /** Where the school takes the presa visione of this communication (`register` for a plain one). */
  channel: ActChannelSchema,
  /** Unread first, then by name. */
  recipients: z.array(
    z.object({
      userId: z.string(),
      displayName: z.string(),
      /** Acknowledged in the register. */
      readAt: z.string().nullable(),
      /** The standing «firmato sul foglio» (HYB-3); null = none. */
      paperRecord: PaperRecordSchema.nullable(),
      /** Where it was acknowledged: `register` or `paper` (new values may be added); null = not yet. */
      where: z.string().nullable(),
    }),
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

const ChoiceCountsSchema = z.object({
  join: z.number(),
  notJoin: z.number(),
  undecided: z.number(),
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
  /** Where the school collects the adhesion (HYB-3). */
  channel: ActChannelSchema,
  /** The latest answers counted by where they were given: the register, the paper sheet. */
  byChannel: z.object({ register: ChoiceCountsSchema, paper: ChoiceCountsSchema }),
  /** Each recipient's latest answer; no answer first, then by name. */
  recipients: z.array(
    z.object({
      userId: z.string(),
      displayName: z.string(),
      choice: z.enum(ADHESION_CHOICES).nullable(),
      answeredAt: z.string().nullable(),
      /** Where the latest answer was given: `register` or `paper`; null = no answer. */
      where: z.string().nullable(),
      /** Who recorded it from the paper sheet; null = given in the register. */
      recordedBy: z.string().nullable(),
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

// ── Circulars between paper and register (HYB-3) ────────────────────────────────────────────

/** «Firmato sul foglio»: the recipients who signed the paper sheet of a circular. */
export const PaperReadsRequestSchema = z.object({
  userIds: z
    .array(idOf('user'))
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, 'each person once'),
});

/**
 * Who was recorded, and who was left as they were: `already_read` (acknowledged in the register,
 * does not sign) or `already_marked` (a standing record: cancel it first). New reasons may be added.
 */
export const PaperReadsResultSchema = z.object({
  recorded: z.array(z.string()),
  skipped: z.array(z.object({ userId: z.string(), reason: z.string() })),
});

/** Adhesions collected on the paper sheet, recorded by the office: added, never edited. */
export const PaperAdhesionsRequestSchema = z.object({
  answers: z
    .array(z.object({ userId: idOf('user'), choice: z.enum(ADHESION_CHOICES) }))
    .min(1)
    .max(500)
    .refine((a) => new Set(a.map((x) => x.userId)).size === a.length, 'each person once'),
});
export const PaperAdhesionsResultSchema = z.object({ recorded: z.number() });

/**
 * The printable sheet of a circular (HYB-3): its text and number, the columns the school's choice
 * asks for (the signature of the presa visione, the choices of the adhesion), the recipients by
 * name. A row already acknowledged in the register is marked and does not sign; an adhesion
 * already declared in the register says so, without what (who strikes is reserved).
 */
export const CircularSheetSchema = z.object({
  id: z.string(),
  number: z.number().nullable(),
  title: z.string(),
  body: z.string(),
  publishedAt: z.string(),
  ackDueOn: z.string().nullable(),
  adhesion: z.object({ kind: z.enum(ADHESION_KINDS), dueOn: z.string().nullable() }).nullable(),
  /** The «Firma» column of the presa visione. */
  signature: z.boolean(),
  /** The columns of the adhesion; empty when the school collects it only in the register. */
  choices: z.array(z.enum(ADHESION_CHOICES)),
  rows: z.array(
    z.object({
      userId: z.string(),
      displayName: z.string(),
      /** Acknowledged in the register: the row says so instead of a signature. */
      readAt: z.string().nullable(),
      /** Already «firmato sul foglio» (a second print). */
      paperAt: z.string().nullable(),
      /** The adhesion is already declared in the register. */
      answeredInRegister: z.boolean(),
    }),
  ),
});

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
export type PaperReadsRequest = z.infer<typeof PaperReadsRequestSchema>;
export type PaperReadsResult = z.infer<typeof PaperReadsResultSchema>;
export type PaperAdhesionsRequest = z.infer<typeof PaperAdhesionsRequestSchema>;
export type PaperAdhesionsResult = z.infer<typeof PaperAdhesionsResultSchema>;
export type CircularSheet = z.infer<typeof CircularSheetSchema>;
export type StrikeNoticeRequest = z.infer<typeof StrikeNoticeRequestSchema>;
export type StrikeNotices = z.infer<typeof StrikeNoticesSchema>;
