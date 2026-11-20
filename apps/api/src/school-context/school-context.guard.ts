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
import {
  effectiveRoles,
  hasSecondFactor,
  isId,
  type Role,
  rolesWithSecondFactor,
  schoolSignInPolicy,
} from '@registro/domain';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { Auth } from '../auth/auth';
import { todayInItaly } from '../common/access';
import { AUTH, DATABASE } from '../common/tokens';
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

    const { roles, passwordDisabledRoles, secondFactorRoles } = await this.rolesIn(
      schoolId,
      session.userId,
    );
    const byMethod = effectiveRoles(
      roles,
      session.signInMethod,
      schoolSignInPolicy(passwordDisabledRoles),
    );
    if (byMethod.length === 0) {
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
    // The school's second-factor rule (SEC-4): without it, the roles that need it are dropped.
    const allowed = rolesWithSecondFactor(
      byMethod,
      secondFactorRoles,
      hasSecondFactor(session.signInMethod, session.secondFactor),
    );
    if (allowed.length === 0) {
      throw new ForbiddenException({
        error: {
          code: 'second_factor_required',
          message: session.twoFactorEnabled
            ? 'Per questo ruolo serve il codice dell’app di autenticazione: esci e rientra con il codice, oppure entra con SPID o CIE.'
            : 'Per questo ruolo serve il secondo fattore: attivalo da «Sicurezza dell’accesso», oppure entra con SPID o CIE.',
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
  ): Promise<{ roles: Role[]; passwordDisabledRoles: Role[]; secondFactorRoles: Role[] }> {
    return withTenant(this.db, schoolId, async (tx) => {
      const rows = await tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, userId),
            or(isNull(memberships.startsOn), lte(memberships.startsOn, todayInItaly())),
            or(isNull(memberships.endsOn), gte(memberships.endsOn, todayInItaly())),
          ),
        );
      // The school's own sign-in rule: roles for which it turned the password off.
      // And the roles for which it asks a second factor after the password.
      const [school] = rows.length
        ? await tx
            .select({
              disabled: schools.passwordDisabledRoles,
              secondFactor: schools.secondFactorRoles,
            })
            .from(schools)
        : [];
      return {
        roles: rows.map((r) => r.role),
        passwordDisabledRoles: school?.disabled ?? [],
        secondFactorRoles: school?.secondFactor ?? [],
      };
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
