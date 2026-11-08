import { z } from 'zod';

// Kept in sync with packages/domain/src/paper-or-register.ts (a test in apps/api checks it).
/**
 * Every school flow is hybrid, paper and register (HYB-1): where a step is taken, as the school
 * decides: the `register` only, `paper` only (the office records the signed sheet), or `both`.
 */
export const ACT_CHANNELS = ['register', 'paper', 'both'] as const;
export const ActChannelSchema = z.enum(ACT_CHANNELS);
export type ActChannel = z.infer<typeof ActChannelSchema>;

/**
 * A signed paper sheet recorded in the register by the office (HYB-1): the record's id, when and
 * by whom it was recorded. Cancelled with a reason, never deleted; only standing ones are shown.
 */
export const PaperRecordSchema = z.object({
  id: z.string(),
  recordedAt: z.string(),
  recordedBy: z.string(),
});
export type PaperRecord = z.infer<typeof PaperRecordSchema>;

/**
 * Where one act stands under the school's choice (HYB-1), as the API computes it: `where` is
 * `register` or `paper` (new values may be added), null = not yet; `askInRegister` whether the
 * register still asks the person; `signOnPaper` whether a printed sheet still wants the signature.
 */
export const ActProgressSchema = z.object({
  where: z.string().nullable(),
  at: z.string().nullable(),
  askInRegister: z.boolean(),
  signOnPaper: z.boolean(),
});
export type ActProgress = z.infer<typeof ActProgressSchema>;
