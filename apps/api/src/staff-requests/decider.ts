import { hasAnyRole, hasCapability } from '../common/access';
import type { SchoolContext } from '../school-context/school-context';

/**
 * Who may decide a request waiting for `deciderRole`: the DSGA his own, the principal his own and
 * those he delegated to the vicario (the delegation does not take the power away from him), the
 * vicario (by his effective role, not a capability: the delegation is personal, PERS-5 may make
 * it dated) the delegated ones. The role is fixed on the request by the school's choice (CONF-1).
 */
export function mayDecide(ctx: SchoolContext, deciderRole: string): boolean {
  if (deciderRole === 'dsga') return hasCapability(ctx, 'staff_requests.decide_ata');
  if (deciderRole === 'vice_principal')
    return (
      hasAnyRole(ctx, ['vice_principal']) || hasCapability(ctx, 'staff_requests.decide_teachers')
    );
  return hasCapability(ctx, 'staff_requests.decide_teachers');
}
