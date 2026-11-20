import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SECOND_FACTOR_ROLES,
  DEFAULT_SIGN_IN_POLICY,
  effectiveRoles,
  hasSecondFactor,
  isSignInMethod,
  rolesWithSecondFactor,
  schoolSignInPolicy,
  secondFactorChangeRefusal,
  secondFactorRolesOf,
} from './sign-in';

describe('second factor (SEC-4)', () => {
  it('counts SPID and CIE as two factors, a password only with a code', () => {
    expect(hasSecondFactor('spid', null)).toBe(true);
    expect(hasSecondFactor('cie', undefined)).toBe(true);
    expect(hasSecondFactor('password', null)).toBe(false);
    expect(hasSecondFactor('password', 'something')).toBe(false);
    expect(hasSecondFactor('password', 'totp')).toBe(true);
    expect(hasSecondFactor('password', 'backup_code')).toBe(true);
  });

  it('drops only the roles that need it, by default the offices and the presidenza', () => {
    expect(
      rolesWithSecondFactor(['teacher', 'secretary'], DEFAULT_SECOND_FACTOR_ROLES, false),
    ).toEqual(['teacher']);
    expect(
      rolesWithSecondFactor(['teacher', 'secretary'], DEFAULT_SECOND_FACTOR_ROLES, true),
    ).toEqual(['teacher', 'secretary']);
    expect(rolesWithSecondFactor(['teacher'], ['teacher'], false)).toEqual([]);
    expect(rolesWithSecondFactor(['principal'], [], false)).toEqual(['principal']);
  });

  it('never binds nor reads an authenticator app with the password alone', () => {
    const refusal = (
      method: 'password' | 'spid',
      secondFactor: unknown,
      change: 'enable' | 'manage',
      enrollmentLink = false,
      enabled = false,
    ) => secondFactorChangeRefusal({ method, secondFactor, change, enabled, enrollmentLink });
    expect(refusal('password', null, 'enable')).toBe('enrollment_link_required');
    expect(refusal('password', null, 'enable', true)).toBeNull();
    expect(refusal('password', null, 'enable', true, true)).toBe('second_factor_session_required');
    expect(refusal('password', null, 'manage', true)).toBe('second_factor_session_required');
    expect(refusal('password', 'totp', 'manage')).toBeNull();
    expect(refusal('password', 'backup_code', 'enable')).toBeNull();
    expect(refusal('spid', null, 'enable')).toBeNull();
    expect(refusal('spid', null, 'manage')).toBeNull();
  });

  it('is asked only of roles that have a password', () => {
    expect(secondFactorRolesOf(['guardian', 'teacher', 'student', 'teacher'])).toEqual(['teacher']);
    expect(DEFAULT_SECOND_FACTOR_ROLES).not.toContain('teacher');
  });
});

describe('effectiveRoles', () => {
  it('lets staff act with a password', () => {
    expect(effectiveRoles(['teacher', 'class_coordinator'], 'password')).toEqual([
      'teacher',
      'class_coordinator',
    ]);
  });

  it('never lets a guardian or student act with a password by default', () => {
    expect(effectiveRoles(['guardian'], 'password')).toEqual([]);
    expect(effectiveRoles(['student'], 'password')).toEqual([]);
  });

  it('drops only the roles the method does not allow', () => {
    expect(effectiveRoles(['teacher', 'guardian'], 'password')).toEqual(['teacher']);
    expect(effectiveRoles(['teacher', 'guardian'], 'spid')).toEqual(['teacher', 'guardian']);
  });

  it('follows the school policy', () => {
    const policy = { ...DEFAULT_SIGN_IN_POLICY, guardian: ['password', 'spid', 'cie'] as const };
    expect(effectiveRoles(['guardian'], 'password', policy)).toEqual(['guardian']);
  });

  it('removes duplicates', () => {
    expect(effectiveRoles(['teacher', 'teacher'], 'cie')).toEqual(['teacher']);
  });
});

describe('isSignInMethod', () => {
  it.each([
    ['password', true],
    ['spid', true],
    ['cie', true],
    ['google', false],
    [undefined, false],
  ])('%j → %s', (value, expected) => {
    expect(isSignInMethod(value)).toBe(expected);
  });
});

describe('schoolSignInPolicy', () => {
  it('takes the password away from the roles the school chose, and nothing else', () => {
    const policy = schoolSignInPolicy(['teacher']);
    expect(policy.teacher).toEqual(['spid', 'cie']);
    expect(policy.secretary).toEqual(['password', 'spid', 'cie']);
    expect(effectiveRoles(['teacher', 'secretary'], 'password', policy)).toEqual(['secretary']);
    expect(schoolSignInPolicy(['guardian']).guardian).toEqual(['spid', 'cie']);
  });
});
