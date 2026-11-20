import { schools, type TenantTransaction } from '@registro/db';
import { DEFAULT_SESSION_OPTIONS, sessionFresh } from '@registro/domain';
import { forbidden } from '../common/api-errors';
import type { SchoolContext } from './school-context';

/**
 * The sensitive actions (the school's sign-in methods, administrative roles, the principal's
 * handover) want a recent sign-in, as recent as the school chose (SEC-5): a session left open
 * on a shared PC cannot hand the school to someone else. Contexts without a session (external
 * tools) never reach these actions.
 */
export async function requireRecentSignIn(
  tx: TenantTransaction,
  ctx: SchoolContext,
): Promise<void> {
  if (!ctx.signedInAt) return;
  const [school] = await tx.select({ freshMinutes: schools.sessionFreshMinutes }).from(schools);
  const minutes = school?.freshMinutes ?? DEFAULT_SESSION_OPTIONS.freshMinutes;
  if (!sessionFresh(ctx.signedInAt, new Date(), minutes))
    throw forbidden(
      'recent_sign_in_required',
      `Per questa azione serve un accesso degli ultimi ${minutes} minuti: esci, entra di nuovo e riprova.`,
    );
}
