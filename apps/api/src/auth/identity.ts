import { authAccounts, type Database, users } from '@registro/db';
import { and, eq, isNull, ne } from 'drizzle-orm';

export type IdentityRefusal =
  | 'unknown_person'
  | 'tax_code_mismatch'
  | 'ambiguous_tax_code'
  /** The identity carries no codice fiscale: nothing the State vouches for to match on. */
  | 'tax_code_missing'
  /**
   * The school registered the person by email only: the codice fiscale is not theirs yet, so a
   * SPID or CIE with that email is not linked in silence (a mailbox shared by two parents).
   */
  | 'tax_code_not_registered';

export type IdentityMatch =
  | {
      ok: true;
      email: string;
      userId: string;
      /** The codice fiscale was written on the person now, from a link made before SEC-1. */
      taxCodeBound: boolean;
      /**
       * The person this same identity (provider and subject) was linked to before SEC-1 by the
       * email alone, although its codice fiscale is another person's: that link is removed.
       */
      unlinkedFrom?: string;
    }
  | { ok: false; reason: IdentityRefusal };

/**
 * The person a SPID or CIE identity belongs to, among those the schools registered (SEC-1). The
 * State vouches for the codice fiscale, not for the email, which the person types at their
 * provider: only the codice fiscale links an identity to a person. Nobody is created.
 *
 * - The codice fiscale of a registered person: that person, whatever the email.
 * - A person found by email who has another codice fiscale: refused.
 * - A person found by email without a codice fiscale: refused until the school registers it
 *   (`tax_code_not_registered`), unless this same identity (provider and subject) was already
 *   linked to them before the rule: then its codice fiscale is written on them now, and from then
 *   on any other one is refused.
 */
export async function matchIdentity(
  authDb: Database,
  claims: {
    taxCode: string | null;
    email: string | null;
    /** `spid` or `cie`, with the subject of the identity at the provider. */
    providerId?: string;
    accountId?: string | null;
  },
): Promise<IdentityMatch> {
  if (!claims.taxCode) return { ok: false, reason: 'tax_code_missing' };
  const byCode = await authDb
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.taxCode, claims.taxCode));
  if (byCode.length > 1) return { ok: false, reason: 'ambiguous_tax_code' };
  const [found] = byCode;
  if (found) {
    // Better Auth signs in the owner of an identity already linked, whatever email it is told:
    // a link made by the email alone to someone else (a mailbox shared by two parents) would
    // open that person's account to the owner of the codice fiscale. The codice decides.
    const unlinked =
      claims.providerId && claims.accountId
        ? await authDb
            .delete(authAccounts)
            .where(
              and(
                eq(authAccounts.providerId, claims.providerId),
                eq(authAccounts.accountId, claims.accountId),
                ne(authAccounts.userId, found.id),
              ),
            )
            .returning({ userId: authAccounts.userId })
        : [];
    return {
      ok: true,
      email: found.email,
      userId: found.id,
      taxCodeBound: false,
      ...(unlinked[0] ? { unlinkedFrom: unlinked[0].userId } : {}),
    };
  }

  if (!claims.email) return { ok: false, reason: 'unknown_person' };
  const [byEmail] = await authDb
    .select({ id: users.id, email: users.email, taxCode: users.taxCode })
    .from(users)
    .where(eq(users.email, claims.email.toLowerCase()));
  if (!byEmail) return { ok: false, reason: 'unknown_person' };
  if (byEmail.taxCode) return { ok: false, reason: 'tax_code_mismatch' };

  // A link of before the rule: the same identity already signed this person in.
  if (claims.providerId && claims.accountId) {
    const [linked] = await authDb
      .select({ id: authAccounts.id })
      .from(authAccounts)
      .where(
        and(
          eq(authAccounts.userId, byEmail.id),
          eq(authAccounts.providerId, claims.providerId),
          eq(authAccounts.accountId, claims.accountId),
        ),
      )
      .limit(1);
    if (linked) {
      const bound = await authDb
        .update(users)
        .set({ taxCode: claims.taxCode, updatedAt: new Date() })
        .where(and(eq(users.id, byEmail.id), isNull(users.taxCode)))
        .returning({ id: users.id });
      if (bound.length === 1)
        return { ok: true, email: byEmail.email, userId: byEmail.id, taxCodeBound: true };
    }
  }
  return { ok: false, reason: 'tax_code_not_registered' };
}
