import { describe, expect, it } from 'vitest';
import { digestDate, effectiveMode, preferenceMatrix } from './notifications';

describe('effectiveMode and preferenceMatrix', () => {
  it('uses the choice of the person, else push at once and email in the digest', () => {
    const prefs = [
      { kind: 'grade' as const, channel: 'email' as const, mode: 'immediate' as const },
    ];
    expect(effectiveMode(prefs, 'grade', 'email')).toBe('immediate');
    expect(effectiveMode(prefs, 'absence', 'email')).toBe('digest');
    expect(effectiveMode(prefs, 'absence', 'push')).toBe('immediate');
    const matrix = preferenceMatrix(prefs);
    expect(matrix).toHaveLength(20);
    expect(matrix[0]).toEqual({ kind: 'grade', channel: 'email', mode: 'immediate' });
  });

  it('sends a substitution at once by email too, unless the person chose otherwise', () => {
    expect(effectiveMode([], 'substitution', 'email')).toBe('immediate');
    expect(
      effectiveMode(
        [{ kind: 'substitution', channel: 'email', mode: 'digest' }],
        'substitution',
        'email',
      ),
    ).toBe('digest');
    expect(preferenceMatrix([]).find((p) => p.kind === 'substitution')).toEqual({
      kind: 'substitution',
      channel: 'email',
      mode: 'immediate',
    });
  });
});

describe('digestDate', () => {
  it('is today before the digest time, tomorrow after', () => {
    expect(digestDate('2026-10-21', '17:59', '18:00')).toBe('2026-10-21');
    expect(digestDate('2026-10-21', '18:00', '18:00')).toBe('2026-10-22');
    expect(digestDate('2026-12-31', '20:00', '18:00')).toBe('2027-01-01');
  });
});
