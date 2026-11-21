import { describe, expect, it } from 'vitest';
import { parseTypedDate } from './date-input';

describe('parseTypedDate', () => {
  it('reads the dates a person types or the browser fills in', () => {
    expect(parseTypedDate('14/03/1990')).toBe('1990-03-14');
    expect(parseTypedDate(' 4-3-1990 ')).toBe('1990-03-04');
    expect(parseTypedDate('14.03.1990')).toBe('1990-03-14');
    expect(parseTypedDate('1990-03-14')).toBe('1990-03-14');
  });

  it('refuses what is not a real date', () => {
    expect(parseTypedDate('31/02/1990')).toBeNull();
    expect(parseTypedDate('14/13/1990')).toBeNull();
    expect(parseTypedDate('14/03')).toBeNull();
    expect(parseTypedDate('')).toBeNull();
  });
});
