import { ID_PREFIX, RoleSchema, SignInMethodSchema } from '@registro/contracts';
import { ID_PREFIXES, ROLES, SIGN_IN_METHODS } from '@registro/domain';
import { describe, expect, it } from 'vitest';
import { sessionProof, taxCodeFromClaims } from './auth';

describe('taxCodeFromClaims', () => {
  it.each([
    [{ fiscal_number: 'TINIT-RSSMRA85T10A562S' }],
    [{ fiscalNumber: 'RSSMRA85T10A562S' }],
    [{ 'https://attributes.eid.gov.it/fiscal_number': 'rssmra85t10a562s' }],
  ])('reads %j', (claims) => {
    expect(taxCodeFromClaims(claims)).toBe('RSSMRA85T10A562S');
  });

  it('returns null without a valid codice fiscale', () => {
    expect(taxCodeFromClaims({ fiscal_number: 'non valido', email: 'x@example.test' })).toBeNull();
  });
});

describe('contracts match the domain vocabulary', () => {
  it('has the same roles', () => {
    expect(RoleSchema.options).toEqual([...ROLES]);
  });

  it('has the same id prefixes for every public entity', () => {
    for (const [entity, prefix] of Object.entries(ID_PREFIX)) {
      expect(ID_PREFIXES[entity as keyof typeof ID_PREFIXES], entity).toBe(prefix);
    }
  });

  it('has the same sign-in methods', () => {
    expect(SignInMethodSchema.options).toEqual([...SIGN_IN_METHODS]);
  });
});

describe('sessionProof (SEC-4)', () => {
  it('marks a password session without a second factor', () => {
    expect(sessionProof({ path: '/sign-in/email' })).toEqual({
      signInMethod: 'password',
      secondFactor: null,
    });
  });

  it('marks the second step of a password sign-in with the factor used', () => {
    expect(sessionProof({ path: '/two-factor/verify-totp' })).toEqual({
      signInMethod: 'password',
      secondFactor: 'totp',
    });
    expect(sessionProof({ path: '/two-factor/verify-backup-code' })).toEqual({
      signInMethod: 'password',
      secondFactor: 'backup_code',
    });
  });

  it('keeps the method of the session it replaces, and drops the factor when turned off', () => {
    expect(
      sessionProof(
        { path: '/two-factor/disable' },
        { signInMethod: 'password', secondFactor: 'totp' },
      ),
    ).toEqual({ signInMethod: 'password', secondFactor: null });
    expect(sessionProof({ path: '/two-factor/verify-totp' }, { signInMethod: 'spid' })).toEqual({
      signInMethod: 'spid',
      secondFactor: null,
    });
  });

  it('takes SPID and CIE from the callback, and refuses what it cannot tell', () => {
    expect(sessionProof({ path: '/callback/:id', params: { id: 'cie' } })).toEqual({
      signInMethod: 'cie',
      secondFactor: null,
    });
    expect(() => sessionProof({ path: '/update-user' })).toThrow();
    expect(() => sessionProof(null, { signInMethod: 'magic' })).toThrow();
  });
});
