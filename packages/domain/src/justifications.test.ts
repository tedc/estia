import { describe, expect, it } from 'vitest';
import {
  checkJustification,
  DEFAULT_JUSTIFICATION_CHANNEL,
  justificationChannelOf,
  justificationForms,
} from './justifications';

const today = '2026-11-08';

describe('justificationForms', () => {
  it('starts with both forms', () => {
    expect(justificationForms(DEFAULT_JUSTIFICATION_CHANNEL)).toEqual({
      familyInRegister: true,
      staffFromPaper: true,
    });
  });

  it('with only the booklet the family has no button; with only the register no paper', () => {
    expect(justificationForms('paper')).toEqual({ familyInRegister: false, staffFromPaper: true });
    expect(justificationForms('register')).toEqual({
      familyInRegister: true,
      staffFromPaper: false,
    });
  });
});

describe('checkJustification', () => {
  const guardian = { kind: 'guardian' as const, guardianMayJustify: true };

  it('lets the family justify in the register unless the school uses only paper', () => {
    expect(checkJustification('both', { by: 'family' }, today)).toEqual({ ok: true });
    expect(checkJustification('register', { by: 'family' }, today)).toEqual({ ok: true });
    expect(checkJustification('paper', { by: 'family' }, today)).toEqual({
      ok: false,
      reason: 'register_justification_disabled',
    });
  });

  it('refuses paper when the school uses only the register', () => {
    expect(
      checkJustification('register', { by: 'staff', signer: guardian, signedOn: today }, today),
    ).toEqual({ ok: false, reason: 'paper_justification_disabled' });
    // A client written before HYB-4 (no signer) is paper too.
    expect(checkJustification('register', { by: 'staff' }, today)).toEqual({
      ok: false,
      reason: 'paper_justification_disabled',
    });
  });

  it('takes the booklet signed by a guardian allowed to justify', () => {
    expect(
      checkJustification('paper', { by: 'staff', signer: guardian, signedOn: '2026-11-07' }, today),
    ).toEqual({ ok: true });
    expect(
      checkJustification(
        'both',
        { by: 'staff', signer: { kind: 'guardian', guardianMayJustify: false } },
        today,
      ),
    ).toEqual({ ok: false, reason: 'signer_not_guardian' });
  });

  it('takes the student as signer only when of age', () => {
    expect(
      checkJustification(
        'both',
        { by: 'staff', signer: { kind: 'student', studentAdult: true } },
        today,
      ),
    ).toEqual({ ok: true });
    expect(
      checkJustification(
        'both',
        { by: 'staff', signer: { kind: 'student', studentAdult: false } },
        today,
      ),
    ).toEqual({ ok: false, reason: 'signer_not_adult' });
  });

  it('refuses a date on the paper after today', () => {
    expect(
      checkJustification('both', { by: 'staff', signer: guardian, signedOn: '2026-11-09' }, today),
    ).toEqual({ ok: false, reason: 'signed_on_in_future' });
  });

  it('keeps the old staff justification without a signer', () => {
    expect(checkJustification('both', { by: 'staff' }, today)).toEqual({ ok: true });
  });
});

describe('justificationChannelOf', () => {
  it('reads a value it no longer knows as paper', () => {
    expect(justificationChannelOf('register')).toBe('register');
    expect(justificationChannelOf('paper')).toBe('paper');
    expect(justificationChannelOf('fax')).toBe('paper');
  });
});
