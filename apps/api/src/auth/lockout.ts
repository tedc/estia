import {
  authSignInFailures,
  type Database,
  memberships,
  schools,
  users,
  withTenant,
} from '@registro/db';
import {
  DEFAULT_SESSION_OPTIONS,
  type Id,
  LOCKOUT_MEMORY_SECONDS,
  type Role,
  type SessionOptions,
  signInLockoutSeconds,
  strictestLockout,
} from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import type { JsonLogger } from '../common/logger';
import { notify } from '../common/notify';

/** How the email typed is counted: the same account however it is written. */
export function lockoutKey(email: unknown): string | null {
  if (typeof email !== 'string') return null;
  const key = email.trim().toLowerCase();
  return key.length > 0 && key.length <= 320 ? key : null;
}

type Policy = Pick<SessionOptions, 'lockoutThreshold' | 'lockoutSeconds'>;

type SchoolOfUser = { schoolId: Id<'school'>; policy: Policy; noticeRoles: Role[] };

/** A password being tried, already counted as a failure (`SignInLockout.begin`). */
export interface SignInAttempt {
  key: string;
  failures: number;
  threshold: number;
  userId: string | null;
  schools: SchoolOfUser[];
}

/**
 * The counter of wrong passwords per account (SEC-3), the same from any address: after the
 * threshold of the person's schools the account waits, longer at every failure, and the person
 * and whom the school chose are told once. Counted by the email typed, whether someone has it or
 * not, so the answer says nothing about who exists. Reads and writes the counter on the auth
 * connection; the school choices and the notices go through the school's own rules.
 */
export class SignInLockout {
  constructor(
    private readonly authDb: Database,
    private readonly appDb: Database,
    private readonly logger?: JsonLogger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Before a password is tried (SEC-3): the attempt is counted at once, as a failure until it
   * proves right, under a lock of the account's row. Guesses sent all together therefore queue on
   * the counter, and no more than the threshold pass before the account waits; the attempt that
   * reaches the threshold sets the wait itself. Answers the seconds to wait, or the attempt.
   */
  async begin(key: string): Promise<{ wait: number } | SignInAttempt> {
    const userId = await this.userOf(key);
    const schoolsOfUser = userId ? await this.schoolsOf(userId) : [];
    const policy = strictestLockout(schoolsOfUser.map((s) => s.policy));
    const now = this.now();
    const memoryStart = now.getTime() - LOCKOUT_MEMORY_SECONDS * 1000;
    return this.authDb.transaction(async (tx) => {
      await tx
        .insert(authSignInFailures)
        .values({ email: key, failures: 0, lastFailedAt: now })
        .onConflictDoNothing();
      const [row] = await tx
        .select()
        .from(authSignInFailures)
        .where(eq(authSignInFailures.email, key))
        .for('update');
      if (row?.lockedUntil && row.lockedUntil > now)
        return { wait: Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 1000) };
      const failures = !row || row.lastFailedAt.getTime() < memoryStart ? 1 : row.failures + 1;
      const wait = signInLockoutSeconds(failures, policy);
      await tx
        .update(authSignInFailures)
        .set({
          failures,
          lastFailedAt: now,
          lockedUntil: wait > 0 ? new Date(now.getTime() + wait * 1000) : null,
        })
        .where(eq(authSignInFailures.email, key));
      return { key, failures, threshold: policy.lockoutThreshold, userId, schools: schoolsOfUser };
    });
  }

  /**
   * After Better Auth answered: the right password clears the counter; a wrong one stays counted
   * (and the person and the school are told when it reached the threshold); any other answer (a
   * malformed request, the limit per address) gives the attempt back, the wait it set stays.
   */
  async finish(attempt: SignInAttempt, status: number): Promise<void> {
    if (status >= 200 && status < 300) return this.succeeded(attempt.key);
    if (status === 401) {
      if (attempt.failures === attempt.threshold && attempt.userId)
        await this.tell(attempt.userId, attempt.schools);
      return;
    }
    await this.authDb
      .update(authSignInFailures)
      .set({ failures: sql`greatest(${authSignInFailures.failures} - 1, 0)` })
      .where(eq(authSignInFailures.email, attempt.key));
  }

  /** The right password: the counter starts again. */
  async succeeded(key: string): Promise<void> {
    await this.authDb.delete(authSignInFailures).where(eq(authSignInFailures.email, key));
  }

  private async userOf(email: string): Promise<string | null> {
    const [user] = await this.authDb
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`);
    return user?.id ?? null;
  }

  /** The schools of the person today, with their choices on the counter. */
  private async schoolsOf(userId: string): Promise<SchoolOfUser[]> {
    const rows = await this.appDb.execute<{ school_id: string }>(
      sql`select distinct school_id from registro_memberships_of(${userId})`,
    );
    const result = [];
    for (const { school_id } of rows.rows) {
      const schoolId = school_id as Id<'school'>;
      const [school] = await withTenant(this.appDb, schoolId, (tx) =>
        tx
          .select({
            threshold: schools.signInLockoutThreshold,
            seconds: schools.signInLockoutSeconds,
            noticeRoles: schools.signInLockoutNoticeRoles,
          })
          .from(schools),
      );
      result.push({
        schoolId,
        policy: {
          lockoutThreshold: school?.threshold ?? DEFAULT_SESSION_OPTIONS.lockoutThreshold,
          lockoutSeconds: school?.seconds ?? DEFAULT_SESSION_OPTIONS.lockoutSeconds,
        },
        noticeRoles: school?.noticeRoles ?? DEFAULT_SESSION_OPTIONS.lockoutNoticeRoles,
      });
    }
    return result;
  }

  /** The notice: to the person and, in each of their schools, to the roles the school chose. */
  private async tell(userId: string, schoolsOfUser: SchoolOfUser[]) {
    for (const { schoolId, noticeRoles } of schoolsOfUser) {
      try {
        await withTenant(this.appDb, schoolId, async (tx) => {
          const today = todayInItaly(this.now());
          const office = noticeRoles.length
            ? await tx
                .select({ userId: memberships.userId })
                .from(memberships)
                .where(
                  and(
                    inArray(memberships.role, noticeRoles),
                    or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
                    or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
                  ),
                )
            : [];
          // The author is nobody: the notice reaches the person too.
          await notify(tx, '', schoolId, {
            kind: 'sign_in_lockout',
            targetId: userId,
            userIds: [userId, ...office.map((o) => o.userId)],
          });
        });
      } catch (error) {
        this.logger?.write('error', 'sign_in_lockout_notice_failed', {
          context: 'auth',
          schoolId,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
}
