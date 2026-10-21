import { describe, expect, it } from 'vitest';
import { adulthoodDate, checkPickupDelegation, guardianMay, isAdult } from './guardianship';

describe('adulthoodDate', () => {
  it('is the eighteenth birthday, 1 March for 29 February in a common year', () => {
    expect(adulthoodDate('2008-10-21')).toBe('2026-10-21');
    expect(adulthoodDate('2008-02-29')).toBe('2026-03-01');
    expect(adulthoodDate('2006-02-28')).toBe('2024-02-28');
    expect(isAdult('2008-10-21', '2026-10-20')).toBe(false);
    expect(isAdult('2008-10-21', '2026-10-21')).toBe(true);
  });
});

describe('guardianMay', () => {
  const minor = {
    accessDenied: false,
    canJustify: true,
    receivesCommunications: true,
    studentIsAdult: false,
  };
  const adult = { ...minor, studentIsAdult: true };
  it('lets a guardian of a minor do everything they are allowed', () => {
    for (const area of ['record', 'meetings', 'communications', 'justify', 'delegate'] as const)
      expect(guardianMay(area, minor)).toBe(true);
    expect(guardianMay('justify', { ...minor, canJustify: false })).toBe(false);
  });

  it('excludes a guardian denied by a court from everything', () => {
    for (const area of ['record', 'meetings', 'communications', 'justify', 'delegate'] as const)
      expect(guardianMay(area, { ...minor, accessDenied: true })).toBe(false);
  });

  it('follows the school for a student of age', () => {
    expect(guardianMay('record', adult)).toBe(true);
    expect(guardianMay('justify', adult)).toBe(false);
    expect(guardianMay('delegate', adult)).toBe(false);
    const policy = { adultAccess: 'communications_only' as const, adultGuardiansCanJustify: true };
    expect(guardianMay('record', adult, policy)).toBe(false);
    expect(guardianMay('communications', adult, policy)).toBe(true);
    expect(guardianMay('justify', adult, policy)).toBe(true);
    expect(
      guardianMay('communications', adult, {
        adultAccess: 'none',
        adultGuardiansCanJustify: false,
      }),
    ).toBe(false);
  });
});

describe('checkPickupDelegation', () => {
  it('wants dates in order and a minor student', () => {
    const draft = {
      validFrom: '2026-10-21',
      validTo: '2027-06-10',
      studentBirthDate: '2012-01-01',
    };
    expect(checkPickupDelegation(draft)).toEqual({ ok: true });
    expect(checkPickupDelegation({ ...draft, validTo: '2026-10-01' })).toMatchObject({
      reason: 'dates_out_of_order',
    });
    expect(checkPickupDelegation({ ...draft, studentBirthDate: '2008-01-01' })).toMatchObject({
      reason: 'student_of_age',
    });
  });
});
