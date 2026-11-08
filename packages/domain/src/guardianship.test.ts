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
    const policy = {
      adultAccess: 'communications_only' as const,
      adultGuardiansCanJustify: true,
      adultStudentsChoose: true,
    };
    expect(guardianMay('record', adult, policy)).toBe(false);
    expect(guardianMay('communications', adult, policy)).toBe(true);
    expect(guardianMay('justify', adult, policy)).toBe(true);
    expect(
      guardianMay('communications', adult, {
        adultAccess: 'none',
        adultGuardiansCanJustify: false,
        adultStudentsChoose: true,
      }),
    ).toBe(false);
  });

  it("follows the student's own choice once of age, area by area", () => {
    const grades = { ...adult, studentConsent: { record: false, communications: true } };
    expect(guardianMay('record', grades)).toBe(false);
    expect(guardianMay('meetings', grades)).toBe(false);
    expect(guardianMay('communications', grades)).toBe(true);
    // The choice replaces the school's rule, in both directions.
    const none = { adultAccess: 'none' as const, adultGuardiansCanJustify: true };
    const all = { ...adult, studentConsent: { record: true, communications: true } };
    expect(guardianMay('record', all, { ...none, adultStudentsChoose: true })).toBe(true);
    expect(guardianMay('justify', all, { ...none, adultStudentsChoose: true })).toBe(true);
    expect(guardianMay('justify', grades, { ...none, adultStudentsChoose: true })).toBe(false);
    // A guardian who chose not to receive communications still does not.
    expect(guardianMay('communications', { ...all, receivesCommunications: false })).toBe(false);
    // Never a pickup delegation, and never for a court-excluded guardian.
    expect(guardianMay('delegate', all)).toBe(false);
    expect(guardianMay('record', { ...all, accessDenied: true })).toBe(false);
  });

  it('ignores the choice of a minor and the choice when the school does not ask for it', () => {
    const consent = { record: false, communications: false };
    expect(guardianMay('record', { ...minor, studentConsent: consent })).toBe(true);
    const fixed = {
      adultAccess: 'full' as const,
      adultGuardiansCanJustify: false,
      adultStudentsChoose: false,
    };
    expect(guardianMay('record', { ...adult, studentConsent: consent }, fixed)).toBe(true);
    expect(guardianMay('communications', { ...adult, studentConsent: consent }, fixed)).toBe(true);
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
