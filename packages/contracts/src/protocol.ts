import { z } from 'zod';
import { CancellationSchema, CancelRequestSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const PROTOCOL_DIRECTIONS = ['incoming', 'outgoing', 'internal'] as const;

const Sha256 = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[0-9a-f]{64}$/, 'expected a SHA-256 in hex');

/** A class of the titolario: a code like «I.3» (its parent «I» must exist) and a title. */
export const AddTitolarioClassSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[IVXLC]+(\.[1-9]\d{0,2}){0,3}$/, 'expected a code like I.3'),
  title: z.string().trim().min(2).max(300),
});

export const TitolarioClassSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  parentId: z.string().nullable(),
  /** Retired classes are kept for the entries that cite them; new entries cannot use them. */
  cancellation: CancellationSchema,
});

export const LoadedTitolarioSchema = z.object({ added: z.number() });

/**
 * A document registered in the protocol. The fingerprint is the SHA-256 of the document: taken
 * from an attachment already in the register, or declared (the file attached to the entry
 * afterwards must have that fingerprint). Nothing of it changes after registration.
 */
export const RegisterProtocolEntrySchema = z
  .object({
    direction: z.enum(PROTOCOL_DIRECTIONS),
    /** The sender (incoming) or the recipient (outgoing, internal). */
    correspondent: z.string().trim().min(2).max(500),
    subject: z.string().trim().min(3).max(1000),
    classId: idOf('protocolClass'),
    /** Number and date of the sender's own protocol, for a document received. */
    senderReference: z.string().trim().min(1).max(100).optional(),
    senderDate: DateSchema.optional(),
    documentAttachmentId: idOf('attachment').optional(),
    documentSha256: Sha256.optional(),
    /** The circular sent with this entry (a published, numbered one). */
    circularId: idOf('communication').optional(),
    /**
     * A reserved entry: the number is in the register for everyone, the content only for the
     * principal, the DSGA, who registers it and the people named in `reservedFor`. Fixed at
     * registration.
     */
    reserved: z.boolean().default(false),
    reservedFor: z.array(idOf('user')).max(20).default([]),
  })
  .refine((v) => !(v.documentAttachmentId && v.documentSha256), {
    message: 'documentAttachmentId or documentSha256, not both',
    path: ['documentSha256'],
  })
  .refine((v) => v.direction === 'incoming' || (v.senderReference === undefined && !v.senderDate), {
    message: 'the sender protocol is of an incoming document',
    path: ['senderReference'],
  });

export const RegisteredProtocolEntrySchema = z.object({
  id: z.string(),
  number: z.number(),
  year: z.number(),
  /** The number as written on the document, «0000012/2026». */
  signature: z.string(),
  registeredAt: z.string(),
  documentSha256: z.string().nullable(),
  /**
   * The segnatura di protocollo (DPR 445/2000, art. 55; Linee guida AgID, allegato 6): the
   * stamp «codice IPA - AOO - registro - numero - data - verso», with the codes the school had at
   * registration (`POST /school/protocol-segnatura-settings`): it never changes afterwards.
   * `null` for an entry registered before the school wrote them. Absent from older servers.
   */
  segnatura: z.string().nullable().optional(),
  /**
   * The Segnatura.xml of the entry, in the response of the registration and of
   * `GET /protocol/entries/:id` (not in lists); `null` as `segnatura`. Also as a file at
   * `GET /protocol/entries/:id/segnatura.xml`.
   */
  segnaturaXml: z.string().nullable().optional(),
});

export const ProtocolEntrySchema = RegisteredProtocolEntrySchema.extend({
  direction: z.enum(PROTOCOL_DIRECTIONS),
  correspondent: z.string(),
  subject: z.string(),
  classId: z.string(),
  classificationCode: z.string(),
  classificationTitle: z.string(),
  senderReference: z.string().nullable(),
  senderDate: z.string().nullable(),
  documentAttachmentId: z.string().nullable(),
  circularId: z.string().nullable(),
  registeredBy: z.string(),
  registeredByName: z.string(),
  /** Reserved: for who may not read it, correspondent and subject read «Riservato». */
  reserved: z.boolean().optional(),
  cancellation: CancellationSchema,
  /** The authorisation of the annulment (DPR 445/2000, art. 54), with the cancellation. */
  cancellationAuthorization: z.string().nullable(),
  /**
   * Carried from the emergency register (DPR 445/2000, art. 63): the number it had there
   * («E0000003/2026»), kept with the ordinary one; null for an ordinary registration.
   */
  emergencySignature: z.string().nullable(),
});

/** An annulment: the reason and the reference of the authorisation. */
export const CancelProtocolEntrySchema = CancelRequestSchema.extend({
  authorization: z.string().trim().min(3).max(300),
});

export const ProtocolListQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2999),
  direction: z.enum(PROTOCOL_DIRECTIONS).optional(),
});

export const DailyRegisterQuerySchema = z.object({
  date: DateSchema,
  format: z.enum(['json', 'csv']).default('json'),
});

/** The entries of a day; `sha256` is the fingerprint of the CSV of the same register. */
export const DailyRegisterSchema = z.object({
  date: z.string(),
  entries: z.array(ProtocolEntrySchema),
  sha256: z.string(),
});

export type AddTitolarioClass = z.infer<typeof AddTitolarioClassSchema>;
export type TitolarioClass = z.infer<typeof TitolarioClassSchema>;
export type LoadedTitolario = z.infer<typeof LoadedTitolarioSchema>;
export type RegisterProtocolEntry = z.infer<typeof RegisterProtocolEntrySchema>;
export type RegisteredProtocolEntry = z.infer<typeof RegisteredProtocolEntrySchema>;
export type ProtocolEntry = z.infer<typeof ProtocolEntrySchema>;
export type CancelProtocolEntry = z.infer<typeof CancelProtocolEntrySchema>;
export type ProtocolListQuery = z.infer<typeof ProtocolListQuerySchema>;
export type DailyRegisterQuery = z.infer<typeof DailyRegisterQuerySchema>;
export type DailyRegister = z.infer<typeof DailyRegisterSchema>;

/** A fascicolo: the documents of one matter, in a class of the titolario. */
export const OpenProtocolFileSchema = z.object({
  classId: idOf('protocolClass'),
  subject: z.string().trim().min(3).max(500),
});
export const FileProtocolEntrySchema = z.object({ entryId: idOf('protocolEntry') });
export const ProtocolFileSchema = z.object({
  id: z.string(),
  classId: z.string(),
  classificationCode: z.string(),
  year: z.number(),
  number: z.number(),
  /** «VII.4/2026/3». */
  signature: z.string(),
  subject: z.string(),
  closedAt: z.string().nullable(),
  entries: z.array(
    z.object({
      linkId: z.string(),
      entryId: z.string(),
      signature: z.string(),
      subject: z.string(),
    }),
  ),
});
export type OpenProtocolFile = z.infer<typeof OpenProtocolFileSchema>;
export type FileProtocolEntry = z.infer<typeof FileProtocolEntrySchema>;
export type ProtocolFile = z.infer<typeof ProtocolFileSchema>;

// ── Emergency register (DPR 445/2000, art. 63) ─────────────────────────────────

// Kept in sync with packages/domain/src/protocol.ts (a test in apps/api checks it).
export const EMERGENCY_NUMBERINGS = ['year', 'register'] as const;
export const EMERGENCY_OPENER_ROLES = ['principal', 'dsga'] as const;

const Instant = z.iso.datetime({ offset: true });

/**
 * The authorisation of the emergency register: when the protocol system stopped being usable
 * and why. Only one register is open at a time.
 */
export const OpenEmergencyRegisterSchema = z.object({
  startedAt: Instant,
  reason: z.string().trim().min(3).max(500),
});

/**
 * The end of the interruption (now, if left out): the register closes and its entries go to the
 * ordinary one.
 */
export const CloseEmergencyRegisterSchema = z.object({ endedAt: Instant.optional() });

/**
 * A document registered in emergency, with the date and time written in the emergency register
 * (between the start of the interruption and now). The file, if any, is attached to the entry of
 * the ordinary register after the closing; here only its fingerprint.
 */
export const RegisterEmergencyEntrySchema = z
  .object({
    direction: z.enum(PROTOCOL_DIRECTIONS),
    correspondent: z.string().trim().min(2).max(500),
    subject: z.string().trim().min(3).max(1000),
    classId: idOf('protocolClass'),
    registeredAt: Instant,
    senderReference: z.string().trim().min(1).max(100).optional(),
    senderDate: DateSchema.optional(),
    documentSha256: Sha256.optional(),
  })
  .refine((v) => v.direction === 'incoming' || (v.senderReference === undefined && !v.senderDate), {
    message: 'the sender protocol is of an incoming document',
    path: ['senderReference'],
  });

export const RegisteredEmergencyEntrySchema = z.object({
  id: z.string(),
  number: z.number(),
  year: z.number(),
  /** «E0000003/2026», or «E2-0000003/2026» when each register numbers on its own. */
  signature: z.string(),
  registeredAt: z.string(),
});

export const EmergencyEntrySchema = RegisteredEmergencyEntrySchema.extend({
  direction: z.enum(PROTOCOL_DIRECTIONS),
  correspondent: z.string(),
  subject: z.string(),
  classificationCode: z.string(),
  registeredByName: z.string(),
  /** The entry of the ordinary register it was carried into, after the closing. */
  carriedEntryId: z.string().nullable(),
  carriedSignature: z.string().nullable(),
});

export const EmergencyRegisterSchema = z.object({
  id: z.string(),
  /** The register of the year, from 1. */
  number: z.number(),
  year: z.number(),
  numbering: z.enum(EMERGENCY_NUMBERINGS),
  prefix: z.string(),
  reason: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  openedByName: z.string(),
  closedByName: z.string().nullable(),
  entries: z.array(EmergencyEntrySchema),
});

/** Each emergency entry with the number it got in the ordinary register, in the same order. */
export const ClosedEmergencyRegisterSchema = z.object({
  id: z.string(),
  carried: z.array(
    z.object({
      emergencyEntryId: z.string(),
      emergencyNumber: z.number(),
      emergencySignature: z.string(),
      entryId: z.string(),
      number: z.number(),
      year: z.number(),
      signature: z.string(),
    }),
  ),
});

export type OpenEmergencyRegister = z.infer<typeof OpenEmergencyRegisterSchema>;
export type CloseEmergencyRegister = z.infer<typeof CloseEmergencyRegisterSchema>;
export type RegisterEmergencyEntry = z.infer<typeof RegisterEmergencyEntrySchema>;
export type RegisteredEmergencyEntry = z.infer<typeof RegisteredEmergencyEntrySchema>;
export type EmergencyEntry = z.infer<typeof EmergencyEntrySchema>;
export type EmergencyRegister = z.infer<typeof EmergencyRegisterSchema>;
export type ClosedEmergencyRegister = z.infer<typeof ClosedEmergencyRegisterSchema>;

/** Protocol the PEC messages received, in this class of the titolario. */
export const PecFetchSchema = z.object({ classId: idOf('protocolClass') });
export const PecFetchedSchema = z.object({
  registered: z.array(
    z.object({ messageId: z.string(), signature: z.string(), documentSha256: z.string() }),
  ),
  alreadyRegistered: z.number(),
});
export const PecSendSchema = z.object({
  to: z.string().trim().email(),
  subject: z.string().trim().min(3).max(1000),
  body: z.string().trim().min(1).max(100_000),
  classId: idOf('protocolClass'),
});
export const PecSentSchema = z.object({
  messageId: z.string(),
  signature: z.string(),
  documentSha256: z.string(),
});
export type PecFetch = z.infer<typeof PecFetchSchema>;
export type PecFetched = z.infer<typeof PecFetchedSchema>;
export type PecSend = z.infer<typeof PecSendSchema>;
export type PecSent = z.infer<typeof PecSentSchema>;

// Kept in sync with packages/domain/src/preservation.ts (a test in apps/api checks it).
export const PRESERVATION_MODES = ['service', 'manual'] as const;
export const PRESERVATION_STATUSES = ['pending', 'sent', 'failed'] as const;

/**
 * The daily register of a past day sent to preservation (PROT-1). Without `packageId` it goes
 * through the conservatore the registro is linked to; with it, the office records a delivery it
 * made by hand on the conservatore's portal (or on paper, citing the receipt), with `sha256`, the
 * fingerprint of the file it uploaded: the full register or the register as the requester reads
 * it (`sha256_required`, `sha256_mismatch`). `simulateRefusal` exists only with the fake
 * conservatore of development and tests.
 */
export const SendPreservationSchema = z.object({
  date: DateSchema,
  packageId: z.string().trim().min(1).max(200).optional(),
  sha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  simulateRefusal: z.boolean().optional(),
});
export const RetryPreservationSchema = SendPreservationSchema.omit({ date: true });

export const PreservationListQuerySchema = z
  .object({ from: DateSchema, to: DateSchema })
  .refine((q) => q.from <= q.to, { message: 'from comes before to', path: ['to'] });

/** One delivery per day: its outcome, the fingerprint sent and the conservatore's package id. */
export const PreservationSchema = z.object({
  id: z.string(),
  date: z.string(),
  status: z.enum(PRESERVATION_STATUSES),
  /**
   * SHA-256 of the CSV sent: the full register through the service; by hand, the file the office
   * uploaded (`GET /protocol/daily-register` as the requester read it, or the full one).
   */
  sha256: z.string(),
  entryCount: z.number(),
  /** `manual` when recorded by the office, otherwise the driver of the conservatore. */
  channel: z.string(),
  packageId: z.string().nullable(),
  failureReason: z.string().nullable(),
  attempts: z.number(),
  lastAttemptAt: z.string().nullable(),
  sentAt: z.string().nullable(),
  requestedBy: z.string(),
});

/** A past day whose register still has to be sent, with its deadline. */
export const DuePreservationSchema = z.object({
  date: z.string(),
  entryCount: z.number(),
  deadline: z.string(),
  overdue: z.boolean(),
});

export type SendPreservation = z.infer<typeof SendPreservationSchema>;
export type RetryPreservation = z.infer<typeof RetryPreservationSchema>;
export type PreservationListQuery = z.infer<typeof PreservationListQuerySchema>;
export type Preservation = z.infer<typeof PreservationSchema>;
export type DuePreservation = z.infer<typeof DuePreservationSchema>;
