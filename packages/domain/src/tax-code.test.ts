import { describe, expect, it } from 'vitest';
import { normalizeTaxCode } from './tax-code';

describe('normalizeTaxCode', () => {
  it.each([
    ['TINIT-RSSMRA85T10A562S', 'RSSMRA85T10A562S'],
    ['RSSMRA85T10A562S', 'RSSMRA85T10A562S'],
    ['  rssmra85t10a562s ', 'RSSMRA85T10A562S'],
    // Omocodia: digits replaced by letters.
    ['RSSMRA85T10A56NS', 'RSSMRA85T10A56NS'],
  ])('reads %j', (value, expected) => {
    expect(normalizeTaxCode(value)).toBe(expected);
  });

  it.each([
    ['RSSMRA85T10A562'],
    ['TINIT-'],
    ['12345678901'],
    ['RSSMRA85Z10A562S'],
    [''],
    [null],
    [42],
  ])('rejects %j', (value) => {
    expect(normalizeTaxCode(value)).toBeNull();
  });
});
