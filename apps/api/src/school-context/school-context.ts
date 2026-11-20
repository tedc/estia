import type { Id, Role, SecondFactor, SignInMethod } from '@registro/domain';

export const SCHOOL_HEADER = 'x-school-id';

/** Who is acting, in which school, as what: attached to the request by SchoolContextGuard. */
export interface SchoolContext {
  userId: Id<'user'>;
  schoolId: Id<'school'>;
  signInMethod: SignInMethod;
  roles: Role[];
  effectiveRoles: Role[];
}

export interface SessionInfo {
  userId: Id<'user'>;
  displayName: string;
  email: string;
  signInMethod: SignInMethod;
  /** How a password session proved the second factor (SEC-4); null without, and for SPID/CIE. */
  secondFactor: SecondFactor | null;
  /** Whether the person has an authenticator app turned on. */
  twoFactorEnabled: boolean;
}
