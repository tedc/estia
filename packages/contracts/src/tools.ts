import { z } from 'zod';
import { CLIENT_GRANT_STATES, CLIENT_SCOPES, TOOL_KINDS } from './client-access';

/** An access the person gave the tool, still working: what it may do and «Revoca». */
export const ToolAccessSchema = z.object({
  grantId: z.string(),
  scopes: z.array(z.enum(CLIENT_SCOPES)),
  state: z.enum(CLIENT_GRANT_STATES),
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
});

/**
 * A tool of the school on the page «Strumenti» (TOOL-3): the tools of this repository (Verifica,
 * Supplenze, Orario) whether registered or not, and every tool the school registered. `kind`
 * is `other` for one the school added; clients tolerate kinds they do not know.
 */
export const ToolSchema = z.object({
  kind: z.union([z.enum(TOOL_KINDS), z.literal('other')]),
  name: z.string(),
  /** What it is for, in a sentence. */
  purpose: z.string(),
  /** The registered client, null while the school has not registered the tool. */
  clientId: z.string().nullable(),
  /** Where it opens: from the address the school registered; null when not registered. */
  openUrl: z.string().nullable(),
  /** What the school lets it do (empty while not registered). */
  scopes: z.array(z.enum(CLIENT_SCOPES)),
  /** Whether this person's roles may connect it (`SCOPE_CAPABILITY`). */
  mayConnect: z.boolean(),
  /** The person's own accesses still working. */
  accesses: z.array(ToolAccessSchema),
});
export type Tool = z.infer<typeof ToolSchema>;
export const ToolListSchema = z.array(ToolSchema);
