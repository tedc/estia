import { Injectable } from '@nestjs/common';
import type {
  ApiClient,
  AuthorizationCode,
  AuthorizeClient,
  ClientConsent,
  ClientGrant,
  CreatedResponse,
  SaveApiClient,
} from '@registro/contracts';
import { apiClients, clientGrants, type TenantTransaction } from '@registro/db';
import {
  AUTHORIZATION_CODE_SECONDS,
  type ClientScope,
  checkRedirectUri,
  grantableScopes,
  hashClientSecret,
  mayGrantScopes,
  newClientSecret,
  newId,
  redirectAllowed,
  teachersMayGrant,
  tokenState,
} from '@registro/domain';
import { and, asc, desc, eq, isNotNull } from 'drizzle-orm';
import { hasAnyRole, hasCapability, PRESIDENZA_ROLES, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';

const REDIRECT_MESSAGES = {
  not_a_url: 'Indirizzo di ritorno non valido: scrivilo intero, con https://.',
  not_https: 'L’indirizzo di ritorno deve essere https (http solo su localhost).',
  has_fragment: 'L’indirizzo di ritorno non può contenere «#».',
  has_credentials: 'L’indirizzo di ritorno non può contenere nome utente o password.',
} as const;

const SCOPE_MESSAGES = {
  unknown_scope: 'Lo strumento chiede un permesso che il registro non conosce.',
  scope_not_allowed: 'Lo strumento chiede più di quanto la scuola gli permette.',
  no_scope: 'La scuola non ha dato permessi a questo strumento.',
} as const;

/**
 * External tools of the school (PRV-2): the presidenza registers them, a teacher consents and the
 * register gives the tool a one-minute code; the teacher and the presidenza revoke the accesses.
 */
@Injectable()
export class ApiClientsService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext): Promise<ApiClient[]> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, async (tx) =>
      (await tx.select().from(apiClients).orderBy(asc(apiClients.name))).map(toApiClient),
    );
  }

  create(ctx: SchoolContext, input: SaveApiClient): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const redirectUris = checkedRedirects(input.redirectUris);
    const id = newId('apiClient');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(apiClients).values({
        id,
        schoolId: ctx.schoolId,
        name: input.name,
        redirectUris,
        scopes: input.scopes,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'api_client.create', targetId: id, details: { ...input } },
      };
    });
  }

  /** Name, addresses and scopes change in place; the accesses already given keep their scopes. */
  update(ctx: SchoolContext, id: string, input: SaveApiClient): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const redirectUris = checkedRedirects(input.redirectUris);
    return this.actions.write(ctx, async (tx) => {
      await activeClient(tx, id);
      await tx
        .update(apiClients)
        .set({ name: input.name, redirectUris, scopes: input.scopes })
        .where(eq(apiClients.id, id));
      return {
        result: { id },
        record: { action: 'api_client.update', targetId: id, details: { ...input } },
      };
    });
  }

  /** An archived tool cannot be connected again and its tokens stop working at once. */
  archive(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await activeClient(tx, id);
      await tx.update(apiClients).set({ archivedAt: new Date() }).where(eq(apiClients.id, id));
      return { result: { id }, record: { action: 'api_client.archive', targetId: id } };
    });
  }

  /**
   * What the consent page shows. A wrong client or address is shown to the teacher, never sent
   * back to the address (RFC 6749 § 4.1.2.1): it might be someone else's.
   */
  consent(
    ctx: SchoolContext,
    input: Omit<AuthorizeClient, 'codeChallenge' | 'codeChallengeMethod'>,
  ): Promise<ClientConsent> {
    return this.actions.read(ctx, async (tx) => {
      const { client, scopes } = await consentable(tx, input);
      requireScopesHolder(ctx, scopes);
      return { clientId: client.id, name: client.name, scopes };
    });
  }

  /** The teacher agrees: a code for the tool, exchanged once within a minute with its verifier. */
  authorize(ctx: SchoolContext, input: AuthorizeClient): Promise<AuthorizationCode> {
    const id = newId('clientGrant');
    const code = newClientSecret(ctx.schoolId);
    return this.actions.write(ctx, async (tx) => {
      const { client, scopes } = await consentable(tx, input);
      requireScopesHolder(ctx, scopes);
      await tx.insert(clientGrants).values({
        id,
        schoolId: ctx.schoolId,
        clientId: client.id,
        userId: ctx.userId,
        scopes,
        signInMethod: ctx.signInMethod,
        redirectUri: input.redirectUri,
        codeHash: hashClientSecret(code),
        codeChallenge: input.codeChallenge,
        codeExpiresAt: new Date(Date.now() + AUTHORIZATION_CODE_SECONDS * 1000),
      });
      return {
        result: { code, redirectUri: input.redirectUri, expiresIn: AUTHORIZATION_CODE_SECONDS },
        record: {
          action: 'client_grant.consent',
          targetId: id,
          details: { clientId: client.id, scopes },
        },
      };
    });
  }

  /** The teacher's own accesses; the presidenza sees every teacher's. Codes never exchanged are left out. */
  grants(ctx: SchoolContext): Promise<ClientGrant[]> {
    const all = hasAnyRole(ctx, PRESIDENZA_ROLES);
    if (!all && !hasCapability(ctx, 'register.admin')) requireTeacher(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ grant: clientGrants, clientName: apiClients.name })
        .from(clientGrants)
        .innerJoin(apiClients, eq(apiClients.id, clientGrants.clientId))
        .where(
          and(
            isNotNull(clientGrants.usedAt),
            all ? undefined : eq(clientGrants.userId, ctx.userId),
          ),
        )
        .orderBy(desc(clientGrants.createdAt));
      const now = new Date();
      return rows.map(({ grant, clientName }) => ({
        id: grant.id,
        clientId: grant.clientId,
        clientName,
        userId: grant.userId,
        scopes: grant.scopes as ClientScope[],
        createdAt: grant.createdAt.toISOString(),
        expiresAt: grant.tokenExpiresAt?.toISOString() ?? null,
        lastUsedAt: grant.lastUsedAt?.toISOString() ?? null,
        state: tokenState(grant, now),
      }));
    });
  }

  /** The tool loses the access at once; the teacher connects it again if they want. */
  revoke(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [grant] = await tx.select().from(clientGrants).where(eq(clientGrants.id, id));
      if (!grant) throw notFound('client_grant_not_found', 'Accesso inesistente.');
      if (grant.userId !== ctx.userId && !hasAnyRole(ctx, PRESIDENZA_ROLES))
        throw forbidden(
          'not_your_grant',
          'Può revocare l’accesso solo chi l’ha dato o la presidenza.',
        );
      if (grant.revokedAt) throw unprocessable('already_revoked', 'L’accesso è già revocato.');
      await tx
        .update(clientGrants)
        .set({ revokedAt: new Date(), revokedBy: ctx.userId })
        .where(eq(clientGrants.id, id));
      return {
        result: { id },
        record: {
          action: 'client_grant.revoke',
          targetId: id,
          details: { clientId: grant.clientId },
        },
      };
    });
  }
}

/**
 * The person consenting holds what the scopes need (`SCOPE_CAPABILITY`): a teacher for
 * assessments, a teacher or the presidenza for «Supplenze» (TOOL-2), the office of the register
 * for the timetable (TOOL-1). Checked once the scopes are known; a family or a student never.
 */
function requireScopesHolder(ctx: SchoolContext, scopes: readonly ClientScope[]): void {
  if (mayGrantScopes(ctx.effectiveRoles, scopes)) return;
  if (teachersMayGrant(scopes)) requireTeacher(ctx);
  throw forbidden(
    'client_role_required',
    'Il tuo ruolo non permette di collegare questo strumento al registro.',
  );
}

function requireTeacher(ctx: SchoolContext): void {
  if (!hasCapability(ctx, 'teaching'))
    throw forbidden('teaching_role_required', 'Solo un docente collega uno strumento al registro.');
}

function checkedRedirects(uris: readonly string[]): string[] {
  for (const uri of uris) {
    const check = checkRedirectUri(uri);
    if (!check.ok) throw badRequest(`redirect_${check.reason}`, REDIRECT_MESSAGES[check.reason]);
  }
  return [...new Set(uris)];
}

async function activeClient(tx: TenantTransaction, id: string) {
  const [client] = await tx.select().from(apiClients).where(eq(apiClients.id, id));
  if (!client || client.archivedAt)
    throw notFound('api_client_not_found', 'Strumento inesistente o archiviato.');
  return client;
}

async function consentable(
  tx: TenantTransaction,
  input: { clientId: string; redirectUri: string; scope: string },
) {
  const client = await activeClient(tx, input.clientId);
  if (!redirectAllowed(client.redirectUris, input.redirectUri))
    throw badRequest(
      'redirect_not_registered',
      'L’indirizzo di ritorno non è tra quelli registrati dalla scuola per questo strumento.',
    );
  const scopes = grantableScopes(input.scope, client.scopes as ClientScope[]);
  if (!scopes.ok) throw badRequest(scopes.reason, SCOPE_MESSAGES[scopes.reason]);
  return { client, scopes: scopes.scopes };
}

function toApiClient(row: typeof apiClients.$inferSelect): ApiClient {
  return {
    id: row.id,
    name: row.name,
    redirectUris: row.redirectUris,
    scopes: row.scopes as ClientScope[],
    archived: row.archivedAt !== null,
    createdAt: row.createdAt.toISOString(),
  };
}
