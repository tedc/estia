import {
  BadRequestException,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { authSessions, type Database, memberships, schools, withTenant } from '@registro/db';
import {
  DEFAULT_SESSION_OPTIONS,
  effectiveRoles,
  hasSecondFactor,
  isId,
  type Role,
  rolesWithSecondFactor,
  schoolSignInPolicy,
  sessionIdle,
} from '@registro/domain';
import { and, eq, gte, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { Auth } from '../auth/auth';
import { todayInItaly } from '../common/access';
import { AUTH, AUTH_DATABASE, DATABASE } from '../common/tokens';
import { membershipInForce } from '../invitations/invitations';
import { SCHOOL_HEADER, type SchoolContext } from './school-context';
import { requireSession } from './session';

type RequestWithContext = FastifyRequest & { schoolContext?: SchoolContext };

/** The last use of a session is written at most this often: not one write per request. */
const LAST_USE_STEP_MS = 60_000;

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
    @Inject(AUTH_DATABASE) private readonly authDb: Database,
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

    const { roles, passwordDisabledRoles, idleMinutes, secondFactorRoles } = await this.rolesIn(
      schoolId,
      session.userId,
    );
    if (roles.length === 0) await this.closeIfNoSchoolLeft(session.userId);
    // The school's inactivity closes the session (SEC-5): on a classroom PC whoever comes next
    // signs in again. Otherwise this use is the new last use.
    const now = new Date();
    if (roles.length > 0 && sessionIdle(session.lastUsedAt, now, idleMinutes)) {
      await this.authDb.delete(authSessions).where(eq(authSessions.id, session.sessionId));
      throw new UnauthorizedException({
        error: {
          code: 'session_expired',
          message: 'La sessione è scaduta per inattività: entra di nuovo.',
        },
      });
    }
    if (now.getTime() - session.lastUsedAt.getTime() > LAST_USE_STEP_MS)
      await this.authDb
        .update(authSessions)
        .set({ updatedAt: now })
        .where(
          and(
            eq(authSessions.id, session.sessionId),
            lt(authSessions.updatedAt, new Date(now.getTime() - LAST_USE_STEP_MS)),
          ),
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
      signedInAt: session.signedInAt,
    };
    return true;
  }

  /**
   * When the last membership of a person has ended, in every school, their sessions close
   * (SEC-5): an account nobody's school knows any more stays signed in nowhere. An invitation still
   * open counts (SEC-8): the person signs in to accept it.
   */
  private async closeIfNoSchoolLeft(userId: string): Promise<void> {
    const left = await this.db.execute<{ school_id: string }>(
      sql`select school_id from registro_memberships_of(${userId})
          union all select school_id from registro_invitations_of(${userId}) limit 1`,
    );
    if (left.rows.length === 0)
      await this.authDb.delete(authSessions).where(eq(authSessions.userId, userId));
  }

  private async rolesIn(
    schoolId: SchoolContext['schoolId'],
    userId: SchoolContext['userId'],
  ): Promise<{
    roles: Role[];
    passwordDisabledRoles: Role[];
    secondFactorRoles: Role[];
    idleMinutes: number;
  }> {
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
      // And the roles for which it asks a second factor after the password.
      const [school] = rows.length
        ? await tx
            .select({
              disabled: schools.passwordDisabledRoles,
              secondFactor: schools.secondFactorRoles,
              idleMinutes: schools.sessionIdleMinutes,
            })
            .from(schools)
        : [];
      return {
        roles: rows.map((r) => r.role),
        passwordDisabledRoles: school?.disabled ?? [],
        secondFactorRoles: school?.secondFactor ?? [],
        idleMinutes: school?.idleMinutes ?? DEFAULT_SESSION_OPTIONS.idleMinutes,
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
