import { describe, expect, it } from 'vitest';
import {
  booksCost,
  capOfLevel,
  checkAdoptionDecision,
  DEFAULT_BOOK_LIST_OPTIONS,
  normalizeActivationCode,
  normalizeDigitalLink,
  normalizeIsbn,
  studentBookList,
} from './textbooks';

describe('book list of a student (TXT-2)', () => {
  const books = [
    { id: 'tba_1', priceCents: 2_000, required: true },
    { id: 'tba_2', priceCents: 1_500, required: false },
    { id: 'tba_3', priceCents: null, required: true },
  ];
  const codes = new Map([['tba_1', 'ABCD-1234']]);
  it('shows every book with its code and both totals by default', () => {
    const list = studentBookList(books, codes, DEFAULT_BOOK_LIST_OPTIONS);
    expect(list.books.map((b) => [b.id, b.activationCode])).toEqual([
      ['tba_1', 'ABCD-1234'],
      ['tba_2', null],
      ['tba_3', null],
    ]);
    expect(list).toMatchObject({ totalCents: 2_000, recommendedTotalCents: 1_500, unpriced: 1 });
  });
  it('follows the school: only the required books, no codes', () => {
    const list = studentBookList(books, codes, {
      familiesSeeRecommended: false,
      activationCodes: false,
    });
    expect(list.books.map((b) => [b.id, b.activationCode])).toEqual([
      ['tba_1', null],
      ['tba_3', null],
    ]);
    expect(list.recommendedTotalCents).toBe(0);
  });
});

describe('digital link and activation code', () => {
  it('accepts only https links with a domain and without credentials', () => {
    expect(normalizeDigitalLink(' https://www.editore.example/libro/123 ')).toBe(
      'https://www.editore.example/libro/123',
    );
    expect(normalizeDigitalLink('http://editore.example')).toBeNull();
    expect(normalizeDigitalLink('javascript:alert(1)')).toBeNull();
    expect(normalizeDigitalLink('https://user:pw@editore.example')).toBeNull();
    expect(normalizeDigitalLink('https://localhost')).toBeNull();
    expect(normalizeDigitalLink('non è un link')).toBeNull();
  });
  it('keeps the code as written, refusing empty ones and control characters', () => {
    expect(normalizeActivationCode('  AB12-CD34 ')).toBe('AB12-CD34');
    expect(normalizeActivationCode('   ')).toBeNull();
    expect(normalizeActivationCode('AB\u000712')).toBeNull();
    expect(normalizeActivationCode('x'.repeat(101))).toBeNull();
  });
});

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
    ).toMatchObject({ totalCents: 5500, overCap: true });
  });
});

describe('spending cap of a class', () => {
  const books = [
    { priceCents: 20_000, required: true },
    { priceCents: 9_000, required: true },
    { priceCents: 5_000, required: false },
    { priceCents: null, required: true },
  ];
  it('counts the required books and warns above the cap and above the tolerance', () => {
    expect(booksCost(books, null)).toEqual({
      totalCents: 29_000,
      overCap: false,
      overTolerance: false,
      unpriced: 1,
    });
    expect(booksCost(books, 28_000, 10)).toMatchObject({ overCap: true, overTolerance: false });
    expect(booksCost(books, 26_000, 10)).toMatchObject({ overCap: true, overTolerance: true });
    expect(booksCost(books, 29_000, 10)).toMatchObject({ overCap: false });
  });
  it('reads the cap of a year of course, 0 meaning none', () => {
    expect(capOfLevel([29_400, 0, 32_000, 0, 0], 1)).toBe(29_400);
    expect(capOfLevel([29_400, 0, 32_000, 0, 0], 2)).toBeNull();
    expect(capOfLevel([], 3)).toBeNull();
  });
});
