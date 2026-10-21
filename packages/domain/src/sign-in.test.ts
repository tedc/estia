import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIGN_IN_POLICY,
  effectiveRoles,
  isSignInMethod,
  schoolSignInPolicy,
} from './sign-in';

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
