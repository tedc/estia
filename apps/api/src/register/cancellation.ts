import type { TenantTransaction } from '@registro/db';
import type { SchoolContext } from '../school-context/school-context';

export interface CancellableRow {
  cancelledAt: Date | null;
  cancelledBy: string | null;
  cancellationReason: string | null;
}

/** The cancellation fields as the API returns them, or null when the act stands. */
export function cancellationOf(row: CancellableRow) {
  if (!row.cancelledAt || !row.cancelledBy) return null;
  return {
    cancelledAt: row.cancelledAt.toISOString(),
    cancelledBy: row.cancelledBy,
    reason: row.cancellationReason ?? '',
  };
}

/** Values for the UPDATE that cancels an act; the database trigger enforces once-only. */
export function cancellationBy(context: SchoolContext, reason: string) {
  return { cancelledAt: new Date(), cancelledBy: context.userId, cancellationReason: reason };
}

export type Tx = TenantTransaction;
