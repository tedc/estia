import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { RoleSchema } from './me';

/**
 * The day's cover sheet for the collaboratori scolastici (SUB-9), in read only: the hours left
 * uncovered now and later, who comes to cover them, the classes to watch until someone arrives,
 * the classes that enter later or leave earlier. Never why a teacher is absent, never who is
 * absent nor other data of the personnel: only who covers what, and class names.
 */

/** Where a profile sees the sheet: its own plesso (the starting value) or the whole school. */
export const COVER_SHEET_SCOPES = ['campus', 'school'] as const;

/**
 * The school's choice (SUB-9): which ATA profiles see the sheet (collaboratori scolastici and
 * DSGA at first), for their plesso or the whole school, whether they may mark «classe vigilata da
 * me», whether the links per plesso without an account work (off at first).
 */
export const CoverSheetSettingsSchema = z.object({
  profiles: z.array(RoleSchema).max(20),
  scope: z.enum(COVER_SHEET_SCOPES),
  supervision: z.boolean(),
  publicLinks: z.boolean(),
});
export type CoverSheetSettings = z.infer<typeof CoverSheetSettingsSchema>;

/** Where an hour stands now: done, going on, to come. New values may be added. */
export const SHEET_HOUR_WHEN = ['past', 'now', 'later'] as const;

export const CoverSheetHourSchema = z.object({
  /** The absent teacher's teaching post: with date and slot it names the hour. */
  teachingId: z.string(),
  classGroupId: z.string(),
  className: z.string(),
  /** The room or laboratory of the hour, when the timetable says it. */
  room: z.string().nullable(),
  slot: z.number(),
  /** Bell times of the hour (`HH:MM`), when the school has them. */
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  /** `past`, `now` or `later`; null without bell times. New values may be added. */
  when: z.string().nullable(),
  /**
   * `uncovered`: nobody yet, the class is to watch; `covered`: `substituteName` comes;
   * `anticipation`: `substituteName` does now a later lesson of theirs. New values may be added.
   */
  status: z.string(),
  substituteName: z.string().nullable(),
  /** «Classe vigilata da»: who of the ATA personnel is watching the class. */
  supervision: z
    .object({
      id: z.string(),
      name: z.string(),
      /** Marked by who reads the sheet: they can take it back. */
      mine: z.boolean(),
      at: z.string(),
    })
    .nullable(),
});
export type CoverSheetHour = z.infer<typeof CoverSheetHourSchema>;

export const CoverSheetSchema = z.object({
  date: z.string(),
  school: z.object({ name: z.string() }),
  /** The plesso of the sheet; null: the whole school. */
  campus: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** The plessi the reader may switch to (empty from a link: one plesso only). */
  campuses: z.array(z.object({ id: z.string(), name: z.string() })),
  /** When the sheet was made, to show «aggiornato alle». */
  generatedAt: z.string(),
  /** Whether the reader may mark «classe vigilata da me». */
  canSupervise: z.boolean(),
  /** By hour, then class. */
  hours: z.array(CoverSheetHourSchema),
  /** Classes that enter later or leave earlier, for the front desk. */
  classChanges: z.array(
    z.object({
      classGroupId: z.string(),
      className: z.string(),
      kind: z.enum(['late_entry', 'early_exit']),
      /** The class enters at this hour (late entry) or leaves after it (early exit; 0: none). */
      atSlot: z.number(),
      /** The bell time of that: when it enters, or when it leaves; null without bell times. */
      atTime: z.string().nullable(),
    }),
  ),
});
export type CoverSheet = z.infer<typeof CoverSheetSchema>;

export const CoverSheetQuerySchema = z.object({
  date: DateSchema.optional(),
  campusId: idOf('campus').optional(),
});
export type CoverSheetQuery = z.infer<typeof CoverSheetQuerySchema>;

/** «Classe vigilata da me» on an hour of the sheet. */
export const MarkSupervisionSchema = z.object({
  teachingId: idOf('teaching'),
  date: DateSchema,
  slot: z.number().int().min(1).max(12),
});
export type MarkSupervision = z.infer<typeof MarkSupervisionSchema>;

/** The links of the plessi, for the presidenza: never the code, which is shown once. */
export const CoverSheetLinkSchema = z.object({
  id: z.string(),
  campusId: z.string(),
  campusName: z.string(),
  createdAt: z.string(),
  createdByName: z.string(),
  /** The last opening, from the audit log; null: never opened. */
  lastOpenedAt: z.string().nullable(),
});
export type CoverSheetLink = z.infer<typeof CoverSheetLinkSchema>;
export const CoverSheetLinkListSchema = z.array(CoverSheetLinkSchema);

export const RotateCoverSheetLinkSchema = z.object({ campusId: idOf('campus') });
export type RotateCoverSheetLink = z.infer<typeof RotateCoverSheetLinkSchema>;

/** The new link: the code is in the answer this once only, the register keeps its hash. */
export const RotatedCoverSheetLinkSchema = z.object({
  id: z.string(),
  campusId: z.string(),
  code: z.string(),
  /** The path of the web page, to put after the address of the register. */
  path: z.string(),
  /** The whole address of the page on the register's web app, to open or share. */
  url: z.string(),
  /** The QR code of `url` (`1` dark, `0` light), to frame with the porter's phone. */
  qrRows: z.array(z.string()),
});
export type RotatedCoverSheetLink = z.infer<typeof RotatedCoverSheetLinkSchema>;

/** The code in a link: 32 characters of base64url. */
export const CoverSheetCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/, 'expected a code');
