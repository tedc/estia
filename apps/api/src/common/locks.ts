import type { TenantTransaction } from '@registro/db';
import { sql } from 'drizzle-orm';

/**
 * One change at a time on an act and its versions (minutes, documents), until the transaction
 * ends. Under READ COMMITTED a trigger does not see what another open transaction did: without it,
 * version 2 could be approved while version 3 is being added, and both would commit.
 */
export async function lockAct(tx: TenantTransaction, kind: string, id: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${kind}:${id}`}))`);
}
