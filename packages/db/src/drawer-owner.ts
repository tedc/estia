import { sql } from 'drizzle-orm';
import type { TenantTransaction } from './tenant';

/**
 * Names the teacher whose drawer this transaction touches (TOOL-48): the restrictive policies of
 * migration 0314 show and accept only the rows of `app.user_id`. Local to the transaction, like
 * `app.school_id`; call it first inside `withTenant()`. Without it the drawer looks empty.
 */
export async function asDrawerOwner(tx: TenantTransaction, userId: string): Promise<void> {
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
}
