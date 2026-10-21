import { hasCapability } from '../common/access';
import type { SchoolContext } from '../school-context/school-context';

/** Who reads the content of a reserved entry: principal and DSGA, who registered it, who is named. */
export function mayReadReserved(
  ctx: SchoolContext,
  entry: { reserved: boolean; registeredBy: string; reservedFor: readonly string[] },
): boolean {
  return (
    !entry.reserved ||
    hasCapability(ctx, 'protocol.cancel') ||
    entry.registeredBy === ctx.userId ||
    entry.reservedFor.includes(ctx.userId)
  );
}
