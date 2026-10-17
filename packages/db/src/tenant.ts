import type { Id } from '@registro/domain';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;
export type TenantTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * Runs `work` in a transaction bound to one school. RLS policies read `app.school_id`, so a
 * query that forgets a WHERE clause still cannot see another school's rows.
 * Tenant-scoped data is only ever touched inside this function.
 */
export async function withTenant<T>(
  db: Database,
  schoolId: Id<'school'>,
  work: (tx: TenantTransaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    // `true` = local to this transaction: the setting dies with it and cannot leak to the pool.
    await tx.execute(sql`select set_config('app.school_id', ${schoolId}, true)`);
    return work(tx);
  });
}
