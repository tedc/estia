import { Inject, Injectable } from '@nestjs/common';
import type { CreatedResponse, Invitation } from '@registro/contracts';
import { type Database, memberships, type TenantTransaction } from '@registro/db';
import type { Id, Role } from '@registro/domain';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { SchoolActions } from '../common/actions';
import { notFound } from '../common/api-errors';
import { DATABASE } from '../common/tokens';
import type { SessionInfo } from '../school-context/school-context';

/**
 * When a new role must wait for the person's consent (SEC-8): an account that existed before this
 * school added it, and that has no role in force here, is invited (the role counts once accepted);
 * an account the school created now, or a person who already belongs to the school, gets the role
 * in force. A pending invitation here makes the next role an invitation too.
 */
export async function invitationFor(
  tx: TenantTransaction,
  userId: string,
  created: boolean,
): Promise<Date | null> {
  if (created) return null;
  const rows = await tx
    .select({ invitedAt: memberships.invitedAt, acceptedAt: memberships.acceptedAt })
    .from(memberships)
    .where(eq(memberships.userId, userId));
  return rows.some((r) => r.invitedAt === null || r.acceptedAt !== null) ? null : new Date();
}

/** The condition "a role in force": never invited, or accepted (SEC-8). */
export const membershipInForce = sql<boolean>`(${memberships.invitedAt} is null or ${memberships.acceptedAt} is not null)`;

type InvitationRow = {
  membership_id: string;
  school_id: string;
  school_name: string;
  role: Role;
  invited_at: Date | string;
};

/**
 * The invitations of the signed-in person, across schools (`registro_invitations_of`, a function
 * that returns only their rows), and the answer to one: accepted, the role is in force; declined,
 * it never will be. Either way the row stays, with when, and `audit_log` has who answered.
 */
@Injectable()
export class InvitationsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly actions: SchoolActions,
  ) {}

  async list(session: SessionInfo): Promise<Invitation[]> {
    const result = await this.db.execute<InvitationRow>(
      sql`select membership_id, school_id, school_name, role, invited_at from registro_invitations_of(${session.userId})`,
    );
    return result.rows.map((r) => ({
      membershipId: r.membership_id,
      schoolId: r.school_id,
      schoolName: r.school_name,
      role: r.role,
      invitedAt: new Date(r.invited_at).toISOString(),
    }));
  }

  answer(
    session: SessionInfo,
    membershipId: string,
    answer: 'accept' | 'decline',
  ): Promise<CreatedResponse> {
    return this.list(session).then((invitations) => {
      const invitation = invitations.find((i) => i.membershipId === membershipId);
      // Someone else's invitation and a missing one answer the same.
      if (!invitation) throw notFound('invitation_not_found', 'Invito inesistente o già risposto.');
      const ctx = {
        userId: session.userId,
        schoolId: invitation.schoolId as Id<'school'>,
        signInMethod: session.signInMethod,
        roles: [],
        effectiveRoles: [],
      };
      return this.actions.write(ctx, async (tx) => {
        const now = new Date();
        const updated = await tx
          .update(memberships)
          .set(answer === 'accept' ? { acceptedAt: now } : { declinedAt: now })
          .where(
            and(
              eq(memberships.id, membershipId),
              eq(memberships.userId, session.userId),
              isNotNull(memberships.invitedAt),
              isNull(memberships.acceptedAt),
              isNull(memberships.declinedAt),
            ),
          )
          .returning({ id: memberships.id });
        if (updated.length === 0)
          throw notFound('invitation_not_found', 'Invito inesistente o già risposto.');
        return {
          result: { id: membershipId },
          record: {
            action: answer === 'accept' ? 'member.invitation_accept' : 'member.invitation_decline',
            targetId: membershipId,
            details: { role: invitation.role },
          },
        };
      });
    });
  }
}
