import { describe, expect, it } from 'vitest';
import { CAPABILITIES, can, capabilitiesOf, mayGrantRole, rolesWith } from './permissions';
import { DEFAULT_SIGN_IN_POLICY } from './sign-in';
import { ROLES } from './vocabulary';

describe('permissions', () => {
  it('keeps the administration of the register as it was, plus the new office roles', () => {
    expect(rolesWith('register.admin')).toEqual([
      'principal',
      'vice_principal',
      'ds_collaborator',
      'secretary',
      'dsga',
      'admin_assistant_students',
    ]);
  });

  it('splits the office: students area and personnel area', () => {
    expect(can(['admin_assistant_students'], 'register.admin')).toBe(true);
    expect(can(['admin_assistant_students'], 'staff.admin')).toBe(false);
    expect(can(['admin_assistant_staff'], 'staff.admin')).toBe(true);
    expect(can(['admin_assistant_staff'], 'register.read')).toBe(false);
    expect(can(['dsga'], 'register.admin') && can(['dsga'], 'staff.admin')).toBe(true);
  });

  it('gives the collaborator of the principal what the vice-principal has', () => {
    expect(capabilitiesOf(['ds_collaborator'])).toEqual(capabilitiesOf(['vice_principal']));
  });

  it('keeps students data away from technical and school assistants', () => {
    for (const role of ['technical_assistant', 'school_assistant', 'digital_animator'] as const)
      expect(capabilitiesOf([role])).toEqual(['staff.member']);
  });

  it('gives a referent only the overview it coordinates', () => {
    expect(capabilitiesOf(['civics_referent'])).toEqual(['staff.member', 'civics.overview']);
    expect(can(['pcto_referent'], 'register.read')).toBe(false);
  });

  it('never makes families personnel', () => {
    expect(capabilitiesOf(['guardian', 'student'])).toEqual([]);
  });

  it('lets exactly the personnel sign in with a password', () => {
    for (const role of ROLES)
      expect(DEFAULT_SIGN_IN_POLICY[role].includes('password')).toBe(
        rolesWith('staff.member').includes(role),
      );
  });

  it('leaves the register of actions to the presidenza', () => {
    expect(rolesWith('audit.read')).toEqual(['principal', 'vice_principal', 'ds_collaborator']);
    for (const role of ['secretary', 'dsga', 'teacher', 'guardian'] as const)
      expect(can([role], 'audit.read')).toBe(false);
  });

  it('lists every capability once', () => {
    expect(new Set(CAPABILITIES).size).toBe(CAPABILITIES.length);
    expect(capabilitiesOf([...ROLES])).toEqual([...CAPABILITIES]);
  });
});

describe('mayGrantRole', () => {
  it('leaves leadership roles to the principal, and the principal to nobody', () => {
    expect(mayGrantRole(['secretary'], 'teacher')).toBe(true);
    expect(mayGrantRole(['secretary'], 'vice_principal')).toBe(false);
    expect(mayGrantRole(['dsga'], 'dsga')).toBe(false);
    expect(mayGrantRole(['principal'], 'dsga')).toBe(true);
    expect(mayGrantRole(['principal'], 'principal')).toBe(false);
  });

  it('lets an office give only what it already holds, besides teaching', () => {
    expect(mayGrantRole(['admin_assistant_students'], 'teacher')).toBe(true);
    expect(mayGrantRole(['admin_assistant_students'], 'guardian')).toBe(true);
    expect(mayGrantRole(['admin_assistant_students'], 'secretary')).toBe(false);
    expect(mayGrantRole(['admin_assistant_students'], 'admin_assistant_staff')).toBe(false);
    expect(mayGrantRole(['admin_assistant_students'], 'inclusion_referent')).toBe(false);
    expect(mayGrantRole(['secretary'], 'admin_assistant_staff')).toBe(true);
    expect(mayGrantRole(['secretary'], 'civics_referent')).toBe(false);
    expect(mayGrantRole(['principal'], 'inclusion_referent')).toBe(true);
  });
});
