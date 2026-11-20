import {
  BadRequestException,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { type Database, memberships, schools, withTenant } from '@registro/db';
import { effectiveRoles, isId, type Role, schoolSignInPolicy } from '@registro/domain';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { Auth } from '../auth/auth';
import { todayInItaly } from '../common/access';
import { AUTH, DATABASE } from '../common/tokens';
import { membershipInForce } from '../invitations/invitations';
import { SCHOOL_HEADER, type SchoolContext } from './school-context';
import { requireSession } from './session';

type RequestWithContext = FastifyRequest & { schoolContext?: SchoolContext };

/**
 * Resolves user → school → roles for every school-scoped request. The school comes from the
 * `X-School-Id` header; roles are read under RLS for that school, then filtered by how the
 * person signed in. No effective role in the school means 403, whatever the person is elsewhere.
 */
@Injectable()
export class SchoolContextGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DATABASE) private readonly db: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const session = await requireSession(this.auth, request);
    const schoolId = request.headers[SCHOOL_HEADER];
    if (typeof schoolId !== 'string' || !isId('school', schoolId)) {
      throw new BadRequestException({
        error: {
          code: 'school_required',
          message: `Header ${SCHOOL_HEADER} mancante o non valido.`,
        },
      });
    }

    const { roles, passwordDisabledRoles } = await this.rolesIn(schoolId, session.userId);
    const allowed = effectiveRoles(
      roles,
      session.signInMethod,
      schoolSignInPolicy(passwordDisabledRoles),
    );
    if (allowed.length === 0) {
      throw new ForbiddenException({
        error: {
          code: roles.length === 0 ? 'not_a_member' : 'sign_in_method_not_allowed',
          message:
            roles.length === 0
              ? 'Nessun ruolo in questa scuola.'
              : 'Per questo ruolo serve l’accesso con SPID o CIE.',
        },
      });
    }

    request.schoolContext = {
      userId: session.userId,
      schoolId,
      signInMethod: session.signInMethod,
      roles,
      effectiveRoles: allowed,
    };
    return true;
  }

  private async rolesIn(
    schoolId: SchoolContext['schoolId'],
    userId: SchoolContext['userId'],
  ): Promise<{ roles: Role[]; passwordDisabledRoles: Role[] }> {
    return withTenant(this.db, schoolId, async (tx) => {
      const rows = await tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, userId),
            // A role waiting for the person's consent is not a role yet (SEC-8).
            membershipInForce,
            or(isNull(memberships.startsOn), lte(memberships.startsOn, todayInItaly())),
            or(isNull(memberships.endsOn), gte(memberships.endsOn, todayInItaly())),
          ),
        );
      // The school's own sign-in rule: roles for which it turned the password off.
      const [school] = rows.length
        ? await tx.select({ disabled: schools.passwordDisabledRoles }).from(schools)
        : [];
      return { roles: rows.map((r) => r.role), passwordDisabledRoles: school?.disabled ?? [] };
    });
  }
}

/** The context SchoolContextGuard attached; use only on routes behind the guard. */
export const CurrentSchool = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<RequestWithContext>();
  if (!request.schoolContext)
    throw new Error('CurrentSchool used on a route without SchoolContextGuard');
  return request.schoolContext;
});
