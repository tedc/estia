import {
  CAMPUS_PUBLISH_RULES,
  CLASS_PUBLISH_RULES,
  PEOPLE_PUBLISH_RULES,
  SCHOOL_PUBLISH_RULES,
} from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { PUBLISH_RULE_LABELS, parseEuro } from './format';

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
