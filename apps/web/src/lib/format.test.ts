import { describe, expect, it } from 'vitest';
import { noteLabel, parseEuro } from './format';

describe('noteLabel', () => {
  it("names a note by the school's category, or by its kind without one", () => {
    expect(noteLabel({ kind: 'didactic', category: { label: 'Nota di merito' } })).toBe(
      'Nota di merito',
    );
    expect(noteLabel({ kind: 'disciplinary', category: null })).toBe('Disciplinare');
    expect(noteLabel({ kind: 'unknown_kind', category: null })).toBe('unknown_kind');
  });
});

describe('parseEuro', () => {
  it('reads amounts written the Italian way', () => {
    expect(parseEuro('1.234,56')).toBe(123_456);
    expect(parseEuro('€ 80')).toBe(8000);
    expect(parseEuro('17,5')).toBe(1750);
    expect(parseEuro('1234.5')).toBe(123_450);
    expect(parseEuro('-500')).toBe(-50_000);
  });

  it('refuses what is not an amount', () => {
    expect(parseEuro('')).toBeNull();
    expect(parseEuro('dieci')).toBeNull();
    expect(parseEuro('1,234')).toBeNull();
  });
});
