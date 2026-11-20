import { describe, expect, it } from 'vitest';
import {
  CLIENT_SCOPES,
  checkRedirectUri,
  codeState,
  grantableScopes,
  hashClientSecret,
  mayGrantScopes,
  newClientSecret,
  pkceChallenge,
  pointsToKeep,
  proposalState,
  redirectAllowed,
  schoolOfClientSecret,
  TOOL_KINDS,
  TOOL_SCOPES,
  teachersMayGrant,
  tokenState,
  verifyPkce,
} from './client-access';
import { newId } from './ids';

describe('redirect addresses of a public client', () => {
  it('accepts https, and http only on the computer itself', () => {
    expect(checkRedirectUri('https://verifiche.example.it/registro').ok).toBe(true);
    expect(checkRedirectUri('http://localhost:5173/callback').ok).toBe(true);
    expect(checkRedirectUri('http://verifiche.example.it/')).toEqual({
      ok: false,
      reason: 'not_https',
    });
    expect(checkRedirectUri('non un indirizzo')).toEqual({ ok: false, reason: 'not_a_url' });
    expect(checkRedirectUri('https://a.example.it/#x')).toEqual({
      ok: false,
      reason: 'has_fragment',
    });
    expect(checkRedirectUri('https://io:pw@a.example.it/')).toEqual({
      ok: false,
      reason: 'has_credentials',
    });
  });

  it('matches the registered address exactly', () => {
    const registered = ['https://a.example.it/cb'];
    expect(redirectAllowed(registered, 'https://a.example.it/cb')).toBe(true);
    expect(redirectAllowed(registered, 'https://a.example.it/cb/')).toBe(false);
    expect(redirectAllowed(registered, 'https://a.example.it/cb?x=1')).toBe(false);
  });
});

describe('scopes', () => {
  const allowed = ['assessments.read', 'grade_proposals.write'] as const;

  it('gives what the school allowed when nothing is asked', () => {
    expect(grantableScopes('', allowed)).toEqual({ ok: true, scopes: [...allowed] });
    expect(grantableScopes('', [])).toEqual({ ok: false, reason: 'no_scope' });
  });

  it('refuses unknown scopes and scopes the school did not allow, without cutting them', () => {
    expect(grantableScopes('assessments.read absences.read', allowed)).toEqual({
      ok: false,
      reason: 'unknown_scope',
    });
    expect(grantableScopes('grade_proposals.write', ['assessments.read'])).toEqual({
      ok: false,
      reason: 'scope_not_allowed',
    });
    expect(grantableScopes('grade_proposals.write  assessments.read', allowed)).toEqual({
      ok: true,
      scopes: ['assessments.read', 'grade_proposals.write'],
    });
  });

  it('gives each tool its own scopes, none shared and none unknown', () => {
    const all = TOOL_KINDS.flatMap((kind) => TOOL_SCOPES[kind]);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...CLIENT_SCOPES].sort());
    // A tool registered for the timetable cannot ask for the grades.
    expect(grantableScopes('grade_proposals.write', TOOL_SCOPES.timetable)).toEqual({
      ok: false,
      reason: 'scope_not_allowed',
    });
  });
});

describe('PKCE (RFC 7636)', () => {
  it('computes the S256 challenge of the RFC example', () => {
    // RFC 7636, appendix B.
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    expect(pkceChallenge(verifier)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    expect(verifyPkce(verifier, 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')).toBe(true);
  });

  it('refuses another verifier or a malformed one', () => {
    const challenge = pkceChallenge('a'.repeat(43));
    expect(verifyPkce('b'.repeat(43), challenge)).toBe(false);
    expect(verifyPkce('short', challenge)).toBe(false);
    expect(verifyPkce('a'.repeat(43), 'plain')).toBe(false);
  });
});

describe('codes and tokens', () => {
  it('carry their school in front, and only their hash is stored', () => {
    const school = newId('school');
    const secret = newClientSecret(school);
    expect(schoolOfClientSecret(secret)).toBe(school);
    expect(hashClientSecret(secret)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashClientSecret(secret)).not.toContain(secret);
    expect(schoolOfClientSecret('sch_x.abc')).toBeNull();
    expect(schoolOfClientSecret(`${newId('user')}.${'a'.repeat(43)}`)).toBeNull();
    expect(schoolOfClientSecret(`${secret}.more`)).toBeNull();
  });

  it('lets a code be exchanged once, within its minute, unless revoked', () => {
    const now = new Date('2026-11-08T10:00:00Z');
    const later = new Date('2026-11-08T10:00:30Z');
    const base = { codeExpiresAt: later, usedAt: null, revokedAt: null };
    expect(codeState(base, now)).toBe('live');
    expect(codeState(base, later)).toBe('expired');
    expect(codeState({ ...base, usedAt: now }, now)).toBe('used');
    expect(codeState({ ...base, revokedAt: now }, now)).toBe('revoked');
  });

  it('lets a token work until it expires or the teacher revokes it', () => {
    const now = new Date('2026-11-08T10:00:00Z');
    const later = new Date('2026-11-08T18:00:00Z');
    expect(tokenState({ tokenExpiresAt: later, revokedAt: null }, now)).toBe('live');
    expect(tokenState({ tokenExpiresAt: later, revokedAt: null }, later)).toBe('expired');
    expect(tokenState({ tokenExpiresAt: null, revokedAt: null }, now)).toBe('expired');
    expect(tokenState({ tokenExpiresAt: later, revokedAt: now }, now)).toBe('revoked');
  });
});

describe('points of a proposal', () => {
  it('keeps them only if the school keeps points', () => {
    expect(pointsToKeep({ points: 18, maxPoints: 24 }, { keepPoints: true })).toEqual({
      ok: true,
      points: 18,
      maxPoints: 24,
    });
    expect(pointsToKeep({ points: 18, maxPoints: 24 }, { keepPoints: false })).toEqual({
      ok: true,
      points: null,
      maxPoints: null,
    });
    expect(pointsToKeep({}, { keepPoints: true })).toEqual({
      ok: true,
      points: null,
      maxPoints: null,
    });
  });

  it('refuses points without the maximum or above it', () => {
    expect(pointsToKeep({ points: 3 }, { keepPoints: true })).toEqual({
      ok: false,
      reason: 'points_without_max',
    });
    expect(pointsToKeep({ points: 30, maxPoints: 24 }, { keepPoints: false })).toEqual({
      ok: false,
      reason: 'points_over_max',
    });
  });

  it('tells a pending proposal from a confirmed or a discarded one', () => {
    const at = new Date();
    expect(proposalState({ confirmedAt: null, cancelledAt: null })).toBe('pending');
    expect(proposalState({ confirmedAt: at, cancelledAt: null })).toBe('confirmed');
    expect(proposalState({ confirmedAt: null, cancelledAt: at })).toBe('discarded');
  });
});

describe('who gives each scope (TOOL-1, TOOL-2)', () => {
  it('the teacher for assessments, the office for the timetable', () => {
    expect(mayGrantScopes(['teacher'], TOOL_SCOPES.assessment)).toBe(true);
    expect(mayGrantScopes(['teacher'], TOOL_SCOPES.timetable)).toBe(false);
    expect(mayGrantScopes(['secretary'], TOOL_SCOPES.timetable)).toBe(true);
    expect(mayGrantScopes(['principal'], TOOL_SCOPES.timetable)).toBe(true);
    expect(mayGrantScopes(['secretary'], TOOL_SCOPES.assessment)).toBe(false);
    expect(mayGrantScopes(['teacher'], [])).toBe(false);
  });

  it('a teacher or the presidenza for «Supplenze», never the presidenza for the rest of a tool', () => {
    expect(mayGrantScopes(['teacher'], TOOL_SCOPES.substitutions)).toBe(true);
    expect(mayGrantScopes(['vice_principal'], TOOL_SCOPES.substitutions)).toBe(true);
    expect(mayGrantScopes(['ds_collaborator'], ['substitutions.read'])).toBe(true);
    expect(mayGrantScopes(['vice_principal'], ['substitutions.read', 'assessments.read'])).toBe(
      false,
    );
    expect(mayGrantScopes(['secretary'], TOOL_SCOPES.substitutions)).toBe(false);
    expect(mayGrantScopes(['guardian'], TOOL_SCOPES.substitutions)).toBe(false);
    expect(mayGrantScopes(['vice_principal'], [])).toBe(false);
  });

  it('tells when only a teacher could give the scopes', () => {
    expect(teachersMayGrant(TOOL_SCOPES.assessment)).toBe(true);
    expect(teachersMayGrant(TOOL_SCOPES.substitutions)).toBe(true);
    expect(teachersMayGrant(TOOL_SCOPES.timetable)).toBe(false);
  });
});
