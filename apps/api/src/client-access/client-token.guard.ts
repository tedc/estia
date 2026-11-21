import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  apiClients,
  clientGrants,
  type Database,
  memberships,
  schools,
  withTenant,
} from '@registro/db';
import {
  type ClientScope,
  effectiveRoles,
  hashClientSecret,
  type Id,
  isSignInMethod,
  mayGrantScopes,
  schoolOfClientSecret,
  schoolSignInPolicy,
  teachersMayGrant,
  tokenState,
} from '@registro/domain';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { todayInItaly } from '../common/access';
import { forbidden, unauthorized } from '../common/api-errors';
import { DATABASE } from '../common/tokens';
import { membershipInForce } from '../invitations/invitations';
import type { SchoolContext } from '../school-context/school-context';

/**
 * A teacher acting through an external tool (PRV-2): the school context of the teacher, as the
 * consent left it, plus the tool, the grant and its scopes. Every call is audited with them.
 */
export interface ClientContext extends SchoolContext {
  clientId: Id<'apiClient'>;
  grantId: Id<'clientGrant'>;
  scopes: readonly ClientScope[];
}

type RequestWithClient = FastifyRequest & { clientContext?: ClientContext };

const invalidToken = () =>
  unauthorized('invalid_token', 'Accesso dello strumento scaduto o revocato: collegalo di nuovo.');

/**
 * Only for the routes of external tools (`/client/…`): a Bearer token, never the session cookie,
 * and the session cookie never opens these routes. The token carries its school in front, so the
 * lookup runs under that school's RLS. The teacher must still be a teacher today, with the roles
 * the sign-in of the consent allows: a revoked membership closes the tool too.
 */
@Injectable()
export class ClientTokenGuard implements CanActivate {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithClient>();
    const header = request.headers.authorization;
    const token = typeof header === 'string' ? /^Bearer (\S+)$/.exec(header)?.[1] : undefined;
    if (!token)
      throw unauthorized('client_token_required', 'Serve l’accesso dello strumento (Bearer).');
    const schoolId = schoolOfClientSecret(token);
    if (!schoolId) throw invalidToken();

    request.clientContext = await withTenant(this.db, schoolId, async (tx) => {
      const [row] = await tx
        .select({ grant: clientGrants, archivedAt: apiClients.archivedAt })
        .from(clientGrants)
        .innerJoin(apiClients, eq(apiClients.id, clientGrants.clientId))
        .where(eq(clientGrants.tokenHash, hashClientSecret(token)));
      const now = new Date();
      if (!row || row.archivedAt || tokenState(row.grant, now) !== 'live') throw invalidToken();
      const method = row.grant.signInMethod;
      if (!isSignInMethod(method)) throw invalidToken();

      const roles = (
        await tx
          .select({ role: memberships.role })
          .from(memberships)
          .where(
            and(
              eq(memberships.userId, row.grant.userId),
              // A role waiting for the person's consent is not a role yet (SEC-8).
              membershipInForce,
              or(isNull(memberships.startsOn), lte(memberships.startsOn, todayInItaly())),
              or(isNull(memberships.endsOn), gte(memberships.endsOn, todayInItaly())),
            ),
          )
      ).map((r) => r.role);
      const [school] = await tx.select({ disabled: schools.passwordDisabledRoles }).from(schools);
      const allowed = effectiveRoles(roles, method, schoolSignInPolicy(school?.disabled ?? []));
      // The person must still hold what the scopes need: a teacher for assessments, a teacher or
      // the presidenza for «Supplenze» (TOOL-2), the office of the register for the timetable (TOOL-1).
      const scopes = row.grant.scopes as ClientScope[];
      if (!mayGrantScopes(allowed, scopes))
        throw teachersMayGrant(scopes)
          ? forbidden('teaching_role_required', 'Lo strumento lavora solo per un docente.')
          : forbidden(
              'client_role_required',
              'Il tuo ruolo non permette più di usare questo strumento con il registro.',
            );
      await tx
        .update(clientGrants)
        .set({ lastUsedAt: now })
        .where(eq(clientGrants.id, row.grant.id));
      return {
        userId: row.grant.userId as Id<'user'>,
        schoolId,
        signInMethod: method,
        roles,
        effectiveRoles: allowed,
        clientId: row.grant.clientId as Id<'apiClient'>,
        grantId: row.grant.id as Id<'clientGrant'>,
        scopes,
      };
    });
    return true;
  }
}

/** The context ClientTokenGuard attached; use only on routes behind the guard. */
export const CurrentClient = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<RequestWithClient>();
  if (!request.clientContext)
    throw new Error('CurrentClient used on a route without ClientTokenGuard');
  return request.clientContext;
});

/** A route of the tool needs its scope; the consent of the teacher said which. */
export function requireScope(ctx: ClientContext, scope: ClientScope): void {
  if (!ctx.scopes.includes(scope))
    throw forbidden('scope_required', `Lo strumento non ha il permesso «${scope}».`);
}
