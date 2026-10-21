import { type Database, users } from '@registro/db';
import { eq } from 'drizzle-orm';

export type IdentityMatch =
  | { ok: true; email: string; userId: string }
  | { ok: false; reason: 'unknown_person' | 'tax_code_mismatch' | 'ambiguous_tax_code' };

/**
 * The person a SPID or CIE identity belongs to, among those the schools registered. The State
 * vouches for the codice fiscale, not for the email: the codice fiscale decides first, then the
 * email of a person registered without one. Nobody is created: an identity the schools do not
 * know, or whose codice fiscale contradicts the person with that email, gets no access.
 */
export async function matchIdentity(
  authDb: Database,
  claims: { taxCode: string | null; email: string | null },
): Promise<IdentityMatch> {
  if (claims.taxCode) {
    const byCode = await authDb
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.taxCode, claims.taxCode));
    if (byCode.length > 1) return { ok: false, reason: 'ambiguous_tax_code' };
    const [found] = byCode;
    if (found) return { ok: true, email: found.email, userId: found.id };
  }
  if (!claims.email) return { ok: false, reason: 'unknown_person' };
  const [byEmail] = await authDb
    .select({ id: users.id, email: users.email, taxCode: users.taxCode })
    .from(users)
    .where(eq(users.email, claims.email.toLowerCase()));
  if (!byEmail) return { ok: false, reason: 'unknown_person' };
  if (claims.taxCode && byEmail.taxCode && byEmail.taxCode !== claims.taxCode)
    return { ok: false, reason: 'tax_code_mismatch' };
  return { ok: true, email: byEmail.email, userId: byEmail.id };
}
