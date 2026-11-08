import {
  CAMPUS_PUBLISH_RULES,
  CAP_VERDICTS,
  CLASS_PUBLISH_RULES,
  PEOPLE_PUBLISH_RULES,
  PUSH_DETAILS,
  SCHOOL_PUBLISH_RULES,
  TEXTBOOK_FORMATS,
} from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import {
  CAP_VERDICT_LABELS,
  noteLabel,
  PUBLISH_RULE_LABELS,
  PUSH_DETAIL_LABELS,
  parseEuro,
  TEXTBOOK_FORMAT_LABELS,
} from './format';

describe('PUSH_DETAIL_LABELS', () => {
  it('names every choice of the school for the text of a push, and nothing else', () => {
    expect(Object.keys(PUSH_DETAIL_LABELS)).toEqual([...PUSH_DETAILS]);
  });
});

describe('PUBLISH_RULE_LABELS', () => {
  it('names every rule the presidenza can choose for who publishes', () => {
    const rules = new Set([
      ...SCHOOL_PUBLISH_RULES,
      ...CAMPUS_PUBLISH_RULES,
      ...CLASS_PUBLISH_RULES,
      ...PEOPLE_PUBLISH_RULES,
    ]);
    for (const rule of rules) expect(PUBLISH_RULE_LABELS[rule]).toBeTruthy();
  });
});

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

describe('textbook labels (TXT-1)', () => {
  it('names every format of a book and every verdict against the cap', () => {
    for (const f of TEXTBOOK_FORMATS) expect(TEXTBOOK_FORMAT_LABELS[f]).toBeTruthy();
    for (const v of CAP_VERDICTS) expect(CAP_VERDICT_LABELS[v]?.[0]).toBeTruthy();
  });
});
