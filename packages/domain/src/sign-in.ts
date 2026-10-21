import type { Role } from './vocabulary';

/**
 * How a person proved who they are. Stored on the session and checked on every request.
 * Add-only, like every vocabulary.
 */
export const SIGN_IN_METHODS = ['password', 'spid', 'cie'] as const;
export type SignInMethod = (typeof SIGN_IN_METHODS)[number];

export type SignInPolicy = Record<Role, readonly SignInMethod[]>;

/**
 * For citizens, public administrations must use SPID or CIE only (CAD, art. 64, as amended by
 * DL 76/2020): guardians and students get no password by default. Staff may also use the
 * school's own credentials. A school can change this, at its own responsibility.
 */
export const DEFAULT_SIGN_IN_POLICY: SignInPolicy = {
  principal: ['password', 'spid', 'cie'],
  vice_principal: ['password', 'spid', 'cie'],
  teacher: ['password', 'spid', 'cie'],
  class_coordinator: ['password', 'spid', 'cie'],
  secretary: ['password', 'spid', 'cie'],
  guardian: ['spid', 'cie'],
  student: ['spid', 'cie'],
  ds_collaborator: ['password', 'spid', 'cie'],
  dsga: ['password', 'spid', 'cie'],
  admin_assistant_students: ['password', 'spid', 'cie'],
  admin_assistant_staff: ['password', 'spid', 'cie'],
  technical_assistant: ['password', 'spid', 'cie'],
  school_assistant: ['password', 'spid', 'cie'],
  digital_animator: ['password', 'spid', 'cie'],
  civics_referent: ['password', 'spid', 'cie'],
  inclusion_referent: ['password', 'spid', 'cie'],
  pcto_referent: ['password', 'spid', 'cie'],
};

/**
 * The policy of one school: the defaults without the password for the roles it chose (SPID or
 * CIE only for them). A school takes methods away, never adds one; every role keeps SPID and CIE.
 */
export function schoolSignInPolicy(passwordDisabledFor: readonly Role[]): SignInPolicy {
  const policy = { ...DEFAULT_SIGN_IN_POLICY };
  for (const role of passwordDisabledFor)
    policy[role] = DEFAULT_SIGN_IN_POLICY[role].filter((method) => method !== 'password');
  return policy;
}

/**
 * The roles a person may act in, given how they signed in. A teacher who is also a parent and
 * signed in with a password acts as a teacher only.
 */
export function effectiveRoles(
  roles: readonly Role[],
  method: SignInMethod,
  policy: SignInPolicy = DEFAULT_SIGN_IN_POLICY,
): Role[] {
  return [...new Set(roles)].filter((role) => policy[role].includes(method));
}

export function isSignInMethod(value: unknown): value is SignInMethod {
  return typeof value === 'string' && (SIGN_IN_METHODS as readonly string[]).includes(value);
}
