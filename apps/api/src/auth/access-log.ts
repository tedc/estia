import { createHmac } from 'node:crypto';
import { accessLog, type Database, users } from '@registro/db';
import { newId, type SignInMethod } from '@registro/domain';
import { eq } from 'drizzle-orm';
import type { JsonLogger } from '../common/logger';

/** What happened at sign-in (`packages/contracts/src/audit-log.ts` › `ACCESS_EVENTS`). */
export type AccessEvent =
  | 'sign_in'
  | 'sign_in_failed'
  | 'identity_linked'
  | 'password_set'
  | 'password_link_requested'
  | 'sign_out';

/**
 * The client address as Fastify resolved it (`request.ip`, which follows `TRUST_PROXY`), handed
 * to Better Auth by `toFetchRequest` (src/auth/routes.ts). Whatever the client sent under this
 * name is dropped there first, so it cannot be forged.
 */
export const CLIENT_IP_HEADER = 'x-registro-client-ip';

export interface AccessRecord {
  event: AccessEvent;
  userId: string | null;
  method: SignInMethod | null;
  /** Hashed before it is stored: never in clear. */
  email?: string | null;
  ipAddress: string | null;
}

/**
 * The email under a keyed hash (HMAC-SHA256 with `AUTH_SECRET`): the failed attempts on one
 * address can be tied together, the address cannot be read back nor guessed without the secret.
 */
export function emailHash(secret: string, email: string): string {
  return createHmac('sha256', secret).update(email.trim().toLowerCase()).digest('hex');
}

/**
 * Writes the sign-in events in `access_log` on the `registro_auth` connection (SEC-11). A failed
 * write is logged, without personal data, and does not block the sign-in: the log is a trace of
 * the door, not the door.
 */
export function accessRecorder(authDb: Database, secret: string, logger?: JsonLogger) {
  return {
    async record(entry: AccessRecord): Promise<void> {
      try {
        await authDb.insert(accessLog).values({
          id: newId('accessEvent'),
          userId: entry.userId,
          event: entry.event,
          method: entry.method,
          emailHash: entry.email ? emailHash(secret, entry.email) : null,
          ipAddress: entry.ipAddress,
        });
      } catch (error) {
        logger?.write('error', 'access_log write failed', {
          context: 'auth',
          event: entry.event,
          // The class and the database code, never the message (it can quote the values).
          error: error instanceof Error ? error.name : 'unknown',
          code: (error as { cause?: { code?: string } } | null)?.cause?.code ?? null,
        });
      }
    },

    /** The person with this email, if any: a failed attempt is shown to their school. */
    async userIdOf(email: unknown): Promise<string | null> {
      if (typeof email !== 'string' || email.length === 0 || email.length > 320) return null;
      const [row] = await authDb
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email.trim().toLowerCase()));
      return row?.id ?? null;
    },
  };
}

export type AccessRecorder = ReturnType<typeof accessRecorder>;

/** The client address of a Better Auth context, as Fastify saw it. */
export function clientIpOf(
  context: { headers?: Headers; request?: Request } | null | undefined,
): string | null {
  const value =
    context?.headers?.get(CLIENT_IP_HEADER) ?? context?.request?.headers.get(CLIENT_IP_HEADER);
  return value ? value.slice(0, 64) : null;
}
