import type { Role } from './vocabulary';

/**
 * Sessions and sign-in, as the school chooses them (SEC-3, SEC-5 of the security audit of 20/11).
 *
 * - `idleMinutes`: a session not used for this long is closed (a classroom PC, an interactive
 *   whiteboard: whoever comes next must not act as the teacher).
 * - `freshMinutes`: the sensitive actions (sign-in methods, roles, the principal's handover) want
 *   a sign-in at most this old; otherwise the person signs in again.
 * - `lockoutThreshold`, `lockoutSeconds`: after this many wrong passwords in a row the account
 *   waits `lockoutSeconds`, doubling at every further failure, from any address.
 * - `lockoutNoticeRoles`: who in the school is told, besides the person.
 */
export interface SessionOptions {
  idleMinutes: number;
  freshMinutes: number;
  lockoutThreshold: number;
  lockoutSeconds: number;
  lockoutNoticeRoles: Role[];
}

export const DEFAULT_SESSION_OPTIONS: SessionOptions = {
  idleMinutes: 60,
  freshMinutes: 15,
  lockoutThreshold: 5,
  lockoutSeconds: 60,
  lockoutNoticeRoles: ['secretary'],
};

/** The bounds the database checks too (`schools_session_settings_check`). */
export const SESSION_BOUNDS = {
  idleMinutes: { min: 5, max: 720 },
  freshMinutes: { min: 1, max: 240 },
  lockoutThreshold: { min: 3, max: 50 },
  lockoutSeconds: { min: 10, max: 3600 },
} as const;

/** However many the failures, one wait is never longer than a day. */
export const MAX_LOCKOUT_SECONDS = 24 * 3600;

/** After this long without a failure the counter of an account starts again from zero. */
export const LOCKOUT_MEMORY_SECONDS = 24 * 3600;

/**
 * The seconds an account waits after `failures` wrong passwords in a row: none below the
 * threshold, then the school's first wait, doubled at every further failure, at most a day.
 */
export function signInLockoutSeconds(
  failures: number,
  options: Pick<SessionOptions, 'lockoutThreshold' | 'lockoutSeconds'>,
): number {
  if (failures < options.lockoutThreshold) return 0;
  const doublings = Math.min(failures - options.lockoutThreshold, 30);
  return Math.min(options.lockoutSeconds * 2 ** doublings, MAX_LOCKOUT_SECONDS);
}

/**
 * A person in several schools: the strictest choice of each (the lowest threshold, the longest
 * wait, every role to tell). Nobody's school known: the register's defaults.
 */
export function strictestLockout(
  options: readonly Pick<SessionOptions, 'lockoutThreshold' | 'lockoutSeconds'>[],
): Pick<SessionOptions, 'lockoutThreshold' | 'lockoutSeconds'> {
  if (options.length === 0)
    return {
      lockoutThreshold: DEFAULT_SESSION_OPTIONS.lockoutThreshold,
      lockoutSeconds: DEFAULT_SESSION_OPTIONS.lockoutSeconds,
    };
  return {
    lockoutThreshold: Math.min(...options.map((o) => o.lockoutThreshold)),
    lockoutSeconds: Math.max(...options.map((o) => o.lockoutSeconds)),
  };
}

/** Whether a session last used at `lastUsedAt` is closed by the school's inactivity. */
export function sessionIdle(lastUsedAt: Date, now: Date, idleMinutes: number): boolean {
  return now.getTime() - lastUsedAt.getTime() > idleMinutes * 60_000;
}

/** Whether a sign-in at `signedInAt` is recent enough for a sensitive action. */
export function sessionFresh(signedInAt: Date, now: Date, freshMinutes: number): boolean {
  return now.getTime() - signedInAt.getTime() <= freshMinutes * 60_000;
}
