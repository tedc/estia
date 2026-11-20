import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { type Id, isId } from './ids';
import { type Capability, can } from './permissions';
import type { Role } from './vocabulary';

/**
 * Access of an external tool (PRV-2, decided 7/11): a browser app such as apps/verifica,
 * apps/supplenze or apps/orario enters the register with the teacher's own access, through OAuth 2
 * with an authorization code and PKCE (RFC 6749, RFC 7636). It is a public client the school
 * registers: no secret, only its exact redirect addresses. It gets narrow scopes and nothing else.
 */
export const CLIENT_SCOPES = [
  /** The teacher's own assessments (verifiche) and the students of their classes, names only. */
  'assessments.read',
  /** Proposed grades for those assessments: they become grades only when the teacher confirms. */
  'grade_proposals.write',
  /**
   * The tool «Supplenze» (TOOL-2): the absences of the day, the timetable of the teachers and the
   * school's substitution criteria, without the reasons of the absences.
   */
  'substitutions.read',
  /** Proposed substitutions: they become substitutions only when a person confirms them. */
  'substitution_proposals.write',
  /** The tool «Orario» (TOOL-1): classes, subjects, chairs, time slots and the wishes of the staff. */
  'timetable.read',
  /** A proposed timetable: it becomes the school's timetable only when a person adopts it. */
  'timetable_proposals.write',
] as const;
export type ClientScope = (typeof CLIENT_SCOPES)[number];

/**
 * The tools of this repository (docs/plans/2026-11-18-strumenti-separati.md), each a separate
 * app (apps/verifica, apps/supplenze, apps/orario) the school registers as a client.
 */
export const TOOL_KINDS = ['assessment', 'substitutions', 'timetable'] as const;
export type ToolKind = (typeof TOOL_KINDS)[number];

/**
 * The scopes each tool asks for, and the presidenza offers when it registers it: the school may
 * still give fewer. Scopes grow by tool, never shared by accident.
 */
export const TOOL_SCOPES: Record<ToolKind, readonly ClientScope[]> = {
  assessment: ['assessments.read', 'grade_proposals.write'],
  substitutions: ['substitutions.read', 'substitution_proposals.write'],
  timetable: ['timetable.read', 'timetable_proposals.write'],
};

/**
 * Who may give a tool each scope, and in whose name the tool then works: any one of the listed
 * capabilities is enough. The teacher for their assessments; the teachers and the presidenza for
 * «Supplenze» (TOOL-2: the presidenza runs the cover dashboard with no teaching post); the office
 * of the register for the timetable (TOOL-1, as in the register, where `register.admin` reads the
 * data of the generator and only the presidenza publishes a draft).
 */
export const SCOPE_CAPABILITY: Record<ClientScope, readonly Capability[]> = {
  'assessments.read': ['teaching'],
  'grade_proposals.write': ['teaching'],
  'substitutions.read': ['teaching', 'presidenza'],
  'substitution_proposals.write': ['teaching', 'presidenza'],
  'timetable.read': ['register.admin'],
  'timetable_proposals.write': ['register.admin'],
};

/** Whether these roles may give (and keep using) every one of the scopes. */
export function mayGrantScopes(roles: readonly Role[], scopes: readonly ClientScope[]): boolean {
  return (
    scopes.length > 0 &&
    scopes.every((s) => SCOPE_CAPABILITY[s].some((capability) => can(roles, capability)))
  );
}

/** Whether a teacher may give every one of the scopes: refusals then say «solo un docente». */
export function teachersMayGrant(scopes: readonly ClientScope[]): boolean {
  return scopes.every((s) => SCOPE_CAPABILITY[s].includes('teaching'));
}

/** The school's choices on external tools: how long an access lasts, whether points are kept. */
export interface ClientAccessOptions {
  /** Minutes an access token lasts before the teacher connects the tool again. */
  tokenMinutes: number;
  /** Whether the points of a proposal are kept (for the teacher and the presidenza only). */
  keepPoints: boolean;
}

/** A working day of correction; the points stay with the teacher, as before the choice existed. */
export const DEFAULT_CLIENT_ACCESS_OPTIONS: ClientAccessOptions = {
  tokenMinutes: 480,
  keepPoints: true,
};
export const CLIENT_TOKEN_MINUTES = { min: 15, max: 1440 } as const;

/**
 * An authorization code is exchanged at once by the tool that asked for it: one minute, used once
 * (RFC 6749 § 4.1.2 asks for a short life). Security, not a school choice.
 */
export const AUTHORIZATION_CODE_SECONDS = 60;

export type RedirectCheck =
  | { ok: true; uri: string }
  | { ok: false; reason: 'not_a_url' | 'not_https' | 'has_fragment' | 'has_credentials' };

/**
 * A redirect address a school may register: https, or http only on the computer itself (a tool
 * run locally). No fragment and no credentials (RFC 6749 § 3.1.2).
 */
export function checkRedirectUri(raw: string): RedirectCheck {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'not_a_url' };
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))
    return { ok: false, reason: 'not_https' };
  if (raw.includes('#')) return { ok: false, reason: 'has_fragment' };
  if (url.username || url.password) return { ok: false, reason: 'has_credentials' };
  return { ok: true, uri: raw };
}

/** A redirect address is accepted only if registered exactly as it is (RFC 6749 § 3.1.2.2). */
export function redirectAllowed(registered: readonly string[], uri: string): boolean {
  return registered.includes(uri);
}

export type ScopeCheck =
  | { ok: true; scopes: ClientScope[] }
  | { ok: false; reason: 'unknown_scope' | 'scope_not_allowed' | 'no_scope' };

/**
 * The scopes a tool asks for (space separated, RFC 6749 § 3.3), among those the school allowed
 * it. Asking nothing means everything it is allowed; asking more than that is refused, not cut.
 */
export function grantableScopes(requested: string, allowed: readonly ClientScope[]): ScopeCheck {
  const asked = [...new Set(requested.split(' ').filter(Boolean))];
  if (asked.length === 0)
    return allowed.length ? { ok: true, scopes: [...allowed] } : { ok: false, reason: 'no_scope' };
  const known = asked.filter((s): s is ClientScope =>
    (CLIENT_SCOPES as readonly string[]).includes(s),
  );
  if (known.length !== asked.length) return { ok: false, reason: 'unknown_scope' };
  if (known.some((s) => !allowed.includes(s))) return { ok: false, reason: 'scope_not_allowed' };
  return { ok: true, scopes: CLIENT_SCOPES.filter((s) => known.includes(s)) };
}

/** RFC 7636 § 4.1: 43 to 128 unreserved characters. */
export function isCodeVerifier(value: string): boolean {
  return /^[A-Za-z0-9\-._~]{43,128}$/.test(value);
}

/** RFC 7636 § 4.2, S256: BASE64URL(SHA256(verifier)). The only method accepted. */
export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

/** A challenge as S256 produces it: 43 base64url characters. */
export function isCodeChallenge(value: string): boolean {
  return /^[A-Za-z0-9\-_]{43}$/.test(value);
}

/** Whether the verifier the tool sends now belongs to the challenge it sent before. */
export function verifyPkce(verifier: string, challenge: string): boolean {
  if (!isCodeVerifier(verifier) || !isCodeChallenge(challenge)) return false;
  const expected = Buffer.from(pkceChallenge(verifier));
  const given = Buffer.from(challenge);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * A code or an access token: the school it belongs to, then 32 random bytes. The school in front
 * lets the API open that school's transaction (RLS) before looking the secret up; only its hash
 * is stored, so the database never holds a usable token.
 */
export function newClientSecret(schoolId: Id<'school'>): string {
  return `${schoolId}.${randomBytes(32).toString('base64url')}`;
}

export function hashClientSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

/** The school of a code or token, or null if it is not one the register made. */
export function schoolOfClientSecret(secret: string): Id<'school'> | null {
  const [schoolId, random, ...rest] = secret.split('.');
  if (rest.length > 0 || !schoolId || !random || !/^[A-Za-z0-9\-_]{43}$/.test(random)) return null;
  return isId('school', schoolId) ? schoolId : null;
}

export const CLIENT_GRANT_STATES = ['live', 'used', 'expired', 'revoked'] as const;
export type ClientGrantState = (typeof CLIENT_GRANT_STATES)[number];

/** Whether a code may still be exchanged: once, within its minute, if not revoked. */
export function codeState(
  grant: { codeExpiresAt: Date; usedAt: Date | null; revokedAt: Date | null },
  now: Date,
): ClientGrantState {
  if (grant.revokedAt) return 'revoked';
  if (grant.usedAt) return 'used';
  return grant.codeExpiresAt.getTime() > now.getTime() ? 'live' : 'expired';
}

/** Whether an access token still opens the register: issued, within its time, not revoked. */
export function tokenState(
  grant: { tokenExpiresAt: Date | null; revokedAt: Date | null },
  now: Date,
): ClientGrantState {
  if (grant.revokedAt) return 'revoked';
  if (!grant.tokenExpiresAt || grant.tokenExpiresAt.getTime() <= now.getTime()) return 'expired';
  return 'live';
}

export type PointsCheck =
  | { ok: true; points: number | null; maxPoints: number | null }
  | { ok: false; reason: 'points_without_max' | 'points_over_max' };

/**
 * The points of a proposal, as the school keeps them: dropped when the school does not keep
 * points, so they never reach the database. Never copied to the grade, never shown to students
 * or families: only the written grade and the comment leave the proposal.
 */
export function pointsToKeep(
  input: { points?: number | null; maxPoints?: number | null },
  options: Pick<ClientAccessOptions, 'keepPoints'>,
): PointsCheck {
  const points = input.points ?? null;
  const maxPoints = input.maxPoints ?? null;
  if (points !== null && maxPoints === null) return { ok: false, reason: 'points_without_max' };
  if (points !== null && maxPoints !== null && points > maxPoints)
    return { ok: false, reason: 'points_over_max' };
  if (!options.keepPoints) return { ok: true, points: null, maxPoints: null };
  return { ok: true, points, maxPoints };
}

export const PROPOSAL_STATES = ['pending', 'confirmed', 'discarded'] as const;
export type ProposalState = (typeof PROPOSAL_STATES)[number];

/** A proposal waits for the teacher; confirmed it is a grade, discarded it stays as a trace. */
export function proposalState(proposal: {
  confirmedAt: Date | null;
  cancelledAt: Date | null;
}): ProposalState {
  if (proposal.confirmedAt) return 'confirmed';
  if (proposal.cancelledAt) return 'discarded';
  return 'pending';
}
