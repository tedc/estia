import type { Database } from '@registro/db';
import { sql } from 'drizzle-orm';

/**
 * The storage of Better Auth's limit per address, in Postgres (`auth_rate_limits`), so every API
 * instance counts the same requests: the count and the reset of the window happen in one
 * statement, so concurrent requests cannot all pass a stale read.
 */
export function databaseRateLimitStorage(authDb: Database, now: () => Date = () => new Date()) {
  let calls = 0;
  return {
    async consume(
      key: string,
      rule: { window: number; max: number },
    ): Promise<{ allowed: boolean; retryAfter: number | null }> {
      const at = now();
      const result = await authDb.execute<{ count: number; window_started_at: Date | string }>(sql`
        INSERT INTO auth_rate_limits (key, count, window_started_at)
        VALUES (${key}, 1, ${at.toISOString()}::timestamptz)
        ON CONFLICT (key) DO UPDATE SET
          count = CASE
            WHEN auth_rate_limits.window_started_at <= ${at.toISOString()}::timestamptz - make_interval(secs => ${rule.window})
            THEN 1 ELSE auth_rate_limits.count + 1 END,
          window_started_at = CASE
            WHEN auth_rate_limits.window_started_at <= ${at.toISOString()}::timestamptz - make_interval(secs => ${rule.window})
            THEN ${at.toISOString()}::timestamptz ELSE auth_rate_limits.window_started_at END
        RETURNING count, window_started_at`);
      // Now and then, the windows finished a day ago go: the table does not grow with addresses.
      if (++calls % 500 === 0)
        await authDb.execute(
          sql`DELETE FROM auth_rate_limits WHERE window_started_at < ${at.toISOString()}::timestamptz - interval '1 day'`,
        );
      const row = result.rows[0];
      if (!row || Number(row.count) <= rule.max) return { allowed: true, retryAfter: null };
      const startedAt = new Date(row.window_started_at).getTime();
      const retryAfter = Math.max(
        1,
        Math.ceil((startedAt + rule.window * 1000 - at.getTime()) / 1000),
      );
      return { allowed: false, retryAfter };
    },
  };
}
