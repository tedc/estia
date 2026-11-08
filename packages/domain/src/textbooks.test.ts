import { describe, expect, it } from 'vitest';
import {
  booksCost,
  capForFormats,
  capOfLevel,
  capVerdict,
  checkAdoptionDecision,
  DEFAULT_BOOK_LIST_OPTIONS,
  DEFAULT_FORMAT_REDUCTIONS,
  normalizeActivationCode,
  normalizeDigitalLink,
  normalizeIsbn,
  studentBookList,
  textbookCostsCsv,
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

describe('cap by the format of the books (TXT-1)', () => {
  const book = (format: 'print_with_digital' | 'mixed' | 'digital', required = true) => ({
    format,
    required,
  });
  const law = DEFAULT_FORMAT_REDUCTIONS;
  it('lowers the cap only when every required book is mixed or digital', () => {
    expect(capForFormats(30_000, [book('print_with_digital'), book('mixed')], law)).toEqual({
      capCents: 30_000,
      reductionPercent: 0,
    });
    expect(capForFormats(30_000, [book('mixed'), book('digital')], law)).toEqual({
      capCents: 27_000,
      reductionPercent: 10,
    });
    expect(
      capForFormats(30_000, [book('digital'), book('print_with_digital', false)], law),
    ).toEqual({ capCents: 21_000, reductionPercent: 30 });
    expect(capForFormats(30_000, [], law)).toEqual({ capCents: 30_000, reductionPercent: 0 });
    expect(capForFormats(null, [book('digital')], law)).toEqual({
      capCents: null,
      reductionPercent: 30,
    });
  });
  it('takes the reductions the school set', () => {
    expect(
      capForFormats(30_000, [book('digital')], { mixedPercent: 0, digitalPercent: 0 }).capCents,
    ).toBe(30_000);
  });
  it('says whether the motivated deliberation covers the excess, only within the tolerance', () => {
    const at = (totalCents: number, motivated = false) =>
      capVerdict({ totalCents, capCents: 30_000, tolerancePercent: 10, motivated });
    expect(
      capVerdict({ totalCents: 1, capCents: null, tolerancePercent: 10, motivated: false }),
    ).toEqual({ verdict: 'no_cap', excessCents: 0 });
    expect(at(30_000)).toEqual({ verdict: 'within', excessCents: 0 });
    expect(at(32_000)).toEqual({ verdict: 'needs_motivation', excessCents: 2_000 });
    expect(at(32_000, true)).toEqual({ verdict: 'covered', excessCents: 2_000 });
    expect(at(33_001, true)).toEqual({ verdict: 'over_tolerance', excessCents: 3_001 });
  });
  it('writes the prospect by year of course and course of study', () => {
    const csv = textbookCostsCsv([
      {
        level: 2,
        courseName: 'Scientifico',
        section: 'A',
        totalCents: 32_000,
        baseCapCents: 30_000,
        reductionPercent: 0,
        capCents: 30_000,
        excessCents: 2_000,
        verdict: 'covered',
        motivationReference: 'Delibera n. 4 del 15/05/2027',
        unpricedBooks: 0,
      },
      {
        level: 1,
        courseName: null,
        section: 'B',
        totalCents: 10_000,
        baseCapCents: null,
        reductionPercent: 0,
        capCents: null,
        excessCents: 0,
        verdict: 'no_cap',
        motivationReference: null,
        unpricedBooks: 1,
      },
    ]);
    const lines = csv.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toMatch(/^Anno di corso;Indirizzo;Classe;Spesa/);
    expect(lines[1]).toBe('1;;1B;100.00;;0;;0.00;Tetto non impostato;;1');
    expect(lines[2]).toBe(
      '2;Scientifico;2A;320.00;300.00;0;300.00;20.00;Coperto dalla delibera motivata;Delibera n. 4 del 15/05/2027;0',
    );
  });
});
