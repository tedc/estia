import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SESSION_OPTIONS,
  MAX_LOCKOUT_SECONDS,
  sessionFresh,
  sessionIdle,
  signInLockoutSeconds,
  strictestLockout,
} from './sessions';

describe('the counter of wrong passwords per account', () => {
  const policy = { lockoutThreshold: 5, lockoutSeconds: 60 };

  it('waits nothing below the threshold, then doubles the wait at every failure', () => {
    expect(signInLockoutSeconds(4, policy)).toBe(0);
    expect(signInLockoutSeconds(5, policy)).toBe(60);
    expect(signInLockoutSeconds(6, policy)).toBe(120);
    expect(signInLockoutSeconds(8, policy)).toBe(480);
  });

  it('never waits more than a day', () => {
    expect(signInLockoutSeconds(500, policy)).toBe(MAX_LOCKOUT_SECONDS);
  });

  it('takes the strictest choice of the schools of a person', () => {
    expect(
      strictestLockout([
        { lockoutThreshold: 8, lockoutSeconds: 30 },
        { lockoutThreshold: 4, lockoutSeconds: 120 },
      ]),
    ).toEqual({ lockoutThreshold: 4, lockoutSeconds: 120 });
    expect(strictestLockout([])).toEqual({
      lockoutThreshold: DEFAULT_SESSION_OPTIONS.lockoutThreshold,
      lockoutSeconds: DEFAULT_SESSION_OPTIONS.lockoutSeconds,
    });
  });
});

describe('the life of a session', () => {
  const now = new Date('2026-11-20T10:00:00Z');

  it('is closed after the inactivity the school chose', () => {
    expect(sessionIdle(new Date('2026-11-20T09:01:00Z'), now, 60)).toBe(false);
    expect(sessionIdle(new Date('2026-11-20T08:59:00Z'), now, 60)).toBe(true);
  });

  it('is fresh for the sensitive actions only shortly after the sign-in', () => {
    expect(sessionFresh(new Date('2026-11-20T09:50:00Z'), now, 15)).toBe(true);
    expect(sessionFresh(new Date('2026-11-20T09:40:00Z'), now, 15)).toBe(false);
  });
});
