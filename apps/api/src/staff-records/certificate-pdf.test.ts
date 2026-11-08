import { describe, expect, it } from 'vitest';
import { serviceSentence } from './certificate-pdf';

describe('serviceSentence', () => {
  it('does not certify current service when the last period has ended', () => {
    const s = serviceSentence('Anna Rossi', [{ to: '2025-06-30' }], '2025-11-08');
    expect(s).toContain('ha prestato servizio');
    expect(s).not.toContain('presta servizio');
  });

  it('says the person serves when the only period is open', () => {
    expect(serviceSentence('Anna Rossi', [{ to: null }], '2025-11-08')).toBe(
      'Si certifica che Anna Rossi presta servizio presso questa istituzione scolastica nel periodo seguente:',
    );
  });

  it('says served and serves when the last of several periods ends after the issue', () => {
    const s = serviceSentence(
      'Anna Rossi',
      [{ to: '2024-06-30' }, { to: '2026-06-30' }],
      '2025-11-08',
    );
    expect(s).toContain('ha prestato e presta servizio');
    expect(s).toContain('nei periodi seguenti');
  });

  it('with several ended periods, says only served', () => {
    const s = serviceSentence(
      'Anna Rossi',
      [{ to: '2024-06-30' }, { to: '2025-06-30' }],
      '2025-11-08',
    );
    expect(s).toContain('ha prestato servizio presso');
  });
});
