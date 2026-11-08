import type { PlanSigner } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { signedText, signerName, signerText } from './plan-signers';

const signer = (change: Partial<PlanSigner>): PlanSigner => ({
  key: 'usr_a',
  role: 'guardian',
  displayName: 'Mamma Verdi',
  expected: true,
  where: null,
  at: null,
  askInRegister: true,
  signOnPaper: true,
  registerSignatureId: null,
  paper: null,
  ...change,
});

describe('plan signers (HYB-6)', () => {
  it('says where each signer signed, or that they have not yet', () => {
    expect(signerText(signer({}))).toBe('non ancora');
    expect(signerText(signer({ where: 'paper', at: '2026-11-07' }))).toBe(
      'firmato su carta il 07/11/2026',
    );
    expect(signerText(signer({ where: 'register', at: '2026-11-07T15:30:00.000Z' }))).toMatch(
      /^firmato nel registro il 07\/11\/2026$/,
    );
    // A place the web does not know yet reads as not signed, never breaks.
    expect(signerText(signer({ where: 'fax', at: '2026-11-07' }))).toBe('non ancora');
  });

  it('names the student as such', () => {
    expect(signerName(signer({ role: 'student', key: 'student', displayName: null }))).toBe(
      'Lo studente (studente)',
    );
    expect(signerName(signer({ role: 'student', displayName: 'Luca Blu' }))).toBe(
      'Luca Blu (studente)',
    );
    expect(signerName(signer({}))).toBe('Mamma Verdi');
  });

  it('counts the signatures under the school rule', () => {
    const base = { channel: 'both' as const, signers: [] };
    expect(signedText({ ...base, signed: false, expectedCount: 2, signedCount: 1 })).toBe(
      '1 di 2: da firmare.',
    );
    expect(signedText({ ...base, signed: true, expectedCount: 2, signedCount: 2 })).toBe(
      '2 di 2: firmato.',
    );
    expect(signedText({ ...base, signed: false, expectedCount: 0, signedCount: 0 })).toMatch(
      /Nessun genitore/,
    );
  });
});
