import { Inject, Injectable } from '@nestjs/common';
import type { TokenRequest, TokenResponse } from '@registro/contracts';
import { apiClients, auditLog, clientGrants, type Database, withTenant } from '@registro/db';
import {
  codeState,
  hashClientSecret,
  newClientSecret,
  newId,
  schoolOfClientSecret,
  verifyPkce,
} from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { badRequest } from '../common/api-errors';
import { DATABASE } from '../common/tokens';
import { clientAccessOf } from '../school-settings/criteria';

const invalidGrant = () =>
  badRequest(
    'invalid_grant',
    'Codice non valido, scaduto o già usato: collega di nuovo lo strumento.',
  );

type Exchange = { ok: true; response: TokenResponse } | { ok: false; reused: boolean };

/**
 * The token endpoint of RFC 6749 § 4.1.3 for public clients: the code, the same redirect
 * address and client, and the PKCE verifier (RFC 7636 § 4.6). The token lasts what the school
 * chose. A code used twice revokes the access it gave (RFC 6749 § 4.1.2): someone else has it.
 */
@Injectable()
export class OAuthService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async exchange(input: TokenRequest): Promise<TokenResponse> {
    const schoolId = schoolOfClientSecret(input.code);
    if (!schoolId) throw invalidGrant();
    const outcome = await withTenant(this.db, schoolId, async (tx): Promise<Exchange> => {
      const [row] = await tx
        .select({ grant: clientGrants, archivedAt: apiClients.archivedAt })
        .from(clientGrants)
        .innerJoin(apiClients, eq(apiClients.id, clientGrants.clientId))
        .where(eq(clientGrants.codeHash, hashClientSecret(input.code)));
      if (!row || row.grant.clientId !== input.client_id) return { ok: false, reused: false };
      const { grant } = row;
      const now = new Date();
      const audit = (action: string, details: Record<string, unknown> = {}) =>
        tx.insert(auditLog).values({
          id: newId('audit'),
          schoolId,
          actorId: grant.userId,
          actorKind: 'human',
          action,
          targetId: grant.id,
          details: { ...details, clientId: grant.clientId, grantId: grant.id },
        });

      const state = codeState(grant, now);
      if (state === 'used') {
        await tx
          .update(clientGrants)
          .set({ revokedAt: now, revokedBy: grant.userId })
          .where(and(eq(clientGrants.id, grant.id), isNull(clientGrants.revokedAt)));
        await audit('client_grant.code_reused');
        return { ok: false, reused: true };
      }
      if (
        state !== 'live' ||
        row.archivedAt ||
        grant.redirectUri !== input.redirect_uri ||
        !verifyPkce(input.code_verifier, grant.codeChallenge)
      )
        return { ok: false, reused: false };

      const { tokenMinutes } = await clientAccessOf(tx);
      const token = newClientSecret(schoolId);
      const updated = await tx
        .update(clientGrants)
        .set({
          usedAt: now,
          tokenHash: hashClientSecret(token),
          tokenExpiresAt: new Date(now.getTime() + tokenMinutes * 60_000),
        })
        .where(and(eq(clientGrants.id, grant.id), isNull(clientGrants.usedAt)))
        .returning({ id: clientGrants.id });
      if (updated.length === 0) return { ok: false, reused: true };
      await audit('client_grant.token', { scopes: grant.scopes });
      return {
        ok: true,
        response: {
          access_token: token,
          token_type: 'Bearer',
          expires_in: tokenMinutes * 60,
          scope: grant.scopes.join(' '),
        },
      };
    });
    if (!outcome.ok) throw invalidGrant();
    return outcome.response;
  }
}
