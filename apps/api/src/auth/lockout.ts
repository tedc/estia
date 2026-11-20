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

  /** The seconds still to wait before this account may try a password, or 0. */
  async waitSeconds(key: string): Promise<number> {
    const [row] = await this.authDb
      .select({ lockedUntil: authSignInFailures.lockedUntil })
      .from(authSignInFailures)
      .where(eq(authSignInFailures.email, key));
    if (!row?.lockedUntil) return 0;
    const left = Math.ceil((row.lockedUntil.getTime() - this.now().getTime()) / 1000);
    return Math.max(0, left);
  }

  /** A wrong password: one more failure, perhaps a wait, the notice when the wait starts. */
  async failed(key: string): Promise<void> {
    const now = this.now();
    const [row] = await this.authDb
      .insert(authSignInFailures)
      .values({ email: key, failures: 1, lastFailedAt: now })
      .onConflictDoUpdate({
        target: authSignInFailures.email,
        set: {
          failures: sql`CASE WHEN ${authSignInFailures.lastFailedAt} < ${now.toISOString()}::timestamptz - make_interval(secs => ${LOCKOUT_MEMORY_SECONDS}) THEN 1 ELSE ${authSignInFailures.failures} + 1 END`,
          lastFailedAt: now,
        },
      })
      .returning({ failures: authSignInFailures.failures });
    const failures = row?.failures ?? 1;
    const userId = await this.userOf(key);
    const schools = userId ? await this.schoolsOf(userId) : [];
    const policy = strictestLockout(schools.map((s) => s.policy));
    const wait = signInLockoutSeconds(failures, policy);
    if (wait === 0) return;
    await this.authDb
      .update(authSignInFailures)
      .set({ lockedUntil: new Date(now.getTime() + wait * 1000) })
      .where(eq(authSignInFailures.email, key));
    if (failures === policy.lockoutThreshold && userId) await this.tell(userId, schools);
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
  private async schoolsOf(
    userId: string,
  ): Promise<{ schoolId: Id<'school'>; policy: Policy; noticeRoles: Role[] }[]> {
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
  private async tell(userId: string, schoolsOfUser: Awaited<ReturnType<typeof this.schoolsOf>>) {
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
