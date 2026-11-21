import { Inject, Injectable } from '@nestjs/common';
import type {
  CloseMemberSessions,
  CloseMySessions,
  MySession,
  SessionsClosed,
  SetDisplayName,
} from '@registro/contracts';
import {
  authSessions,
  type Database,
  memberships,
  type TenantTransaction,
  users,
} from '@registro/db';
import { isId } from '@registro/domain';
import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';
import { ADMIN_ROLES, PRESIDENZA_ROLES, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound, unprocessable } from '../common/api-errors';
import { AUTH_DATABASE } from '../common/tokens';
import { membershipInForce } from '../invitations/invitations';
import type { SchoolContext, SessionInfo } from '../school-context/school-context';

/**
 * The devices of a person and the end of sessions (SEC-5), the name a person shows (SEC-6). My own
 * sessions are read and closed on the auth connection; a member's are closed by the presidenza
 * through `registro_revoke_member_sessions`, in the same transaction as its row of `audit_log`.
 */
@Injectable()
export class SessionsService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(AUTH_DATABASE) private readonly authDb: Database,
  ) {}

  /** My open sessions, the newest first, never their tokens. */
  async mine(session: SessionInfo): Promise<MySession[]> {
    const rows = await this.authDb
      .select({
        id: authSessions.id,
        signInMethod: authSessions.signInMethod,
        createdAt: authSessions.createdAt,
        updatedAt: authSessions.updatedAt,
        expiresAt: authSessions.expiresAt,
        userAgent: authSessions.userAgent,
      })
      .from(authSessions)
      .where(and(eq(authSessions.userId, session.userId), gt(authSessions.expiresAt, new Date())))
      .orderBy(desc(authSessions.createdAt));
    return rows.map((r) => ({
      id: r.id,
      signInMethod: r.signInMethod,
      signedInAt: r.createdAt.toISOString(),
      lastUsedAt: r.updatedAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      userAgent: r.userAgent,
      current: r.id === session.sessionId,
    }));
  }

  /** «Esci da tutti i dispositivi»: every session of mine, or every other one. */
  async closeMine(session: SessionInfo, input: CloseMySessions): Promise<SessionsClosed> {
    const closed = await this.authDb
      .delete(authSessions)
      .where(
        input.keepCurrent
          ? and(eq(authSessions.userId, session.userId), ne(authSessions.id, session.sessionId))
          : eq(authSessions.userId, session.userId),
      )
      .returning({ id: authSessions.id });
    return { closed: closed.length };
  }

  /** The presidenza closes every session of a member of the school, with the reason. */
  closeMember(
    ctx: SchoolContext,
    userId: string,
    input: CloseMemberSessions,
  ): Promise<SessionsClosed> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    if (!isId('user', userId)) throw notFound('member_not_found', 'Persona inesistente.');
    return this.actions.write(ctx, async (tx) => {
      // A person only invited here, not yet accepted, is not a member (SEC-8): their sessions
      // are of their other schools.
      if (!(await inForceHere(tx, userId)))
        throw notFound('member_not_found', 'Persona inesistente in questa scuola.');
      const result = await tx.execute<{ closed: number }>(
        sql`select registro_revoke_member_sessions(${userId}) as closed`,
      );
      const closed = Number(result.rows[0]?.closed ?? 0);
      return {
        result: { closed },
        record: {
          action: 'member.sessions_close',
          targetId: userId,
          details: { closed, reason: input.reason },
        },
      };
    });
  }

  /**
   * The name a person shows, changed by the office of the school (SEC-6): never by the person
   * themselves. Messages and circulars already sent keep their name (`author_name`).
   */
  setDisplayName(
    ctx: SchoolContext,
    userId: string,
    input: SetDisplayName,
  ): Promise<{ id: string }> {
    requireAnyRole(ctx, ADMIN_ROLES);
    if (!isId('user', userId)) throw notFound('member_not_found', 'Persona inesistente.');
    return this.actions.write(ctx, async (tx) => {
      const [member] = await tx
        .select({ displayName: users.displayName })
        .from(users)
        .where(eq(users.id, userId));
      // The name is the person's in every school: never changed by a school that only invited them.
      if (!member || !(await inForceHere(tx, userId)))
        throw notFound('member_not_found', 'Persona inesistente in questa scuola.');
      if (member.displayName === input.displayName)
        throw unprocessable('display_name_unchanged', 'Il nome è già questo.');
      await tx.update(users).set({ displayName: input.displayName }).where(eq(users.id, userId));
      return {
        result: { id: userId },
        record: {
          action: 'member.display_name_change',
          targetId: userId,
          details: {
            previous: member.displayName,
            displayName: input.displayName,
            reason: input.reason,
          },
        },
      };
    });
  }
}

/** Whether the person holds a role in force in the current school (not only invited, SEC-8). */
async function inForceHere(tx: TenantTransaction, userId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), membershipInForce))
    .limit(1);
  return rows.length > 0;
}
