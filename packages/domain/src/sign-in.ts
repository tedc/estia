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

/**
 * How a session proved the second factor after the password (SEC-4): the code of an
 * authenticator app, or one of the single-use recovery codes. Add-only.
 */
export const SECOND_FACTORS = ['totp', 'backup_code'] as const;
export type SecondFactor = (typeof SECOND_FACTORS)[number];

export function isSecondFactor(value: unknown): value is SecondFactor {
  return typeof value === 'string' && (SECOND_FACTORS as readonly string[]).includes(value);
}

/**
 * The roles that need a second factor after the password, until the school chooses others: the
 * presidenza and the offices, who act on every student and on the personnel. SPID and CIE
 * already have two factors (level 2 or more), so they need nothing more.
 */
export const DEFAULT_SECOND_FACTOR_ROLES: readonly Role[] = [
  'principal',
  'vice_principal',
  'ds_collaborator',
  'dsga',
  'secretary',
  'admin_assistant_students',
  'admin_assistant_staff',
];

/** Whether a session counts as having two factors: SPID and CIE always, a password with a code. */
export function hasSecondFactor(method: SignInMethod, secondFactor: unknown): boolean {
  return method !== 'password' || isSecondFactor(secondFactor);
}

/**
 * The roles left once the school's second-factor rule is applied: without the second factor the
 * roles that need it are dropped, the others stay (a teacher who also works in the office still
 * teaches). Applied after `effectiveRoles`.
 */
export function rolesWithSecondFactor(
  roles: readonly Role[],
  requiredFor: readonly Role[],
  satisfied: boolean,
): Role[] {
  if (satisfied) return [...roles];
  return roles.filter((role) => !requiredFor.includes(role));
}

/**
 * The roles a school may ask a second factor of: those with a password by default. Families and
 * students sign in with SPID or CIE, which already have two factors.
 */
export function secondFactorRolesOf(roles: readonly Role[]): Role[] {
  return [...new Set(roles)]
    .filter((role) => DEFAULT_SIGN_IN_POLICY[role]?.includes('password'))
    .sort();
}

/** What a person does to their own second factor (SEC-4). */
export type SecondFactorChange =
  /** Sets up an authenticator app for the first time. */
  | 'enable'
  /** Turns it off, reads its key again or makes new recovery codes. */
  | 'manage';

/**
 * Why a session may not change the second factor, or null when it may. A password alone never
 * binds an authenticator app nor reads one: whoever stole the password would bind their own phone
 * and from then on pass the school's rule. So:
 * - SPID, CIE, or a password with the code: allowed;
 * - a password alone, to set up the first app: only within the days after the person chose the
 *   password from a link sent to their email (`enrollmentLink`), the proof that they are the
 *   owner of the mailbox; otherwise `enrollment_link_required` (a new link by email, or SPID/CIE);
 * - a password alone, for anything else, or once an app is on: `second_factor_session_required`
 *   (a session opened before the app was turned on: sign in again with the code).
 */
export function secondFactorChangeRefusal(input: {
  method: SignInMethod;
  secondFactor: unknown;
  change: SecondFactorChange;
  /** The person already has an authenticator app turned on. */
  enabled: boolean;
  enrollmentLink: boolean;
}): 'enrollment_link_required' | 'second_factor_session_required' | null {
  if (hasSecondFactor(input.method, input.secondFactor)) return null;
  if (input.change === 'manage' || input.enabled) return 'second_factor_session_required';
  return input.enrollmentLink ? null : 'enrollment_link_required';
}
