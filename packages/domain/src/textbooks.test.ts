import { describe, expect, it } from 'vitest';
import { booksCost, checkAdoptionDecision, normalizeIsbn } from './textbooks';

describe('normalizeIsbn', () => {
  it('checks the digit and keeps ISBN-13', () => {
    expect(normalizeIsbn('978-88-08-18227-2')).toBe('9788808182272');
    expect(normalizeIsbn('9788808182273')).toBeNull();
    expect(normalizeIsbn('0-306-40615-2')).toBe('9780306406157');
    expect(normalizeIsbn('0306406153')).toBeNull();
    expect(normalizeIsbn('080442957X')).toBe('9780804429573');
    expect(normalizeIsbn('abc')).toBeNull();
  });
});

describe('checkAdoptionDecision and booksCost', () => {
  it('decides once with a reference, sums the required books against the cap', () => {
    expect(
      checkAdoptionDecision({ status: 'proposed', reference: 'Delibera n. 12 del 15/05/2027' }),
    ).toEqual({ ok: true });
    expect(checkAdoptionDecision({ status: 'approved', reference: 'x' })).toMatchObject({
      reason: 'already_decided',
    });
    expect(checkAdoptionDecision({ status: 'proposed', reference: ' ' })).toMatchObject({
      reason: 'reference_required',
    });
    expect(
      booksCost(
        [
          { priceCents: 2500, required: true },
          { priceCents: 1800, required: false },
          { priceCents: 3000, required: true },
        ],
        5000,
      ),
    ).toEqual({ totalCents: 5500, overCap: true });
  });
});
