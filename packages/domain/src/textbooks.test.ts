import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import {
  adoptionsCsv,
  booksCost,
  capForFormats,
  capOfLevel,
  capVerdict,
  checkAdoptionDecision,
  checkLoanCriteria,
  checkLoanDelivery,
  checkLoanReturn,
  DEFAULT_BOOK_LIST_OPTIONS,
  DEFAULT_FORMAT_REDUCTIONS,
  DEFAULT_TEXTBOOK_LOAN_POLICY,
  DEFAULT_TEXTBOOK_PUBLICATION,
  isLoanOverdue,
  isReturnByDay,
  loanDueOn,
  normalizeActivationCode,
  normalizeDigitalLink,
  normalizeIsbn,
  type PublishableAdoption,
  publicBookLists,
  rankLoanRequests,
  studentBookList,
  TEXTBOOK_EXPORT_HEADER,
  textbookCostsCsv,
} from './textbooks';

describe("books on loan (comodato d'uso)", () => {
  const request = (
    id: string,
    iseeCents: number | null,
    submittedAt: string,
    extra: { dependentChildren?: number | null; level?: number | null } = {},
  ) => ({
    id,
    iseeCents,
    submittedAt,
    dependentChildren: extra.dependentChildren ?? null,
    level: extra.level ?? 2,
  });
  const a = request('a', 1_200_000, '2026-09-02T10:00:00Z');
  const b = request('b', 800_000, '2026-09-03T10:00:00Z', { dependentChildren: 1 });
  const c = request('c', null, '2026-09-01T10:00:00Z', { dependentChildren: 3, level: 1 });
  const d = request('d', 800_000, '2026-09-04T10:00:00Z', { dependentChildren: 1 });
  const ids = (r: { request: { id: string } }[]) => r.map((x) => x.request.id);

  it('ranks by the criteria of the school, in its order', () => {
    const byIsee = rankLoanRequests([a, b, c, d], DEFAULT_TEXTBOOK_LOAN_POLICY);
    // Lower ISEE first, without one last; same ISEE: who asked first.
    expect(ids(byIsee)).toEqual(['b', 'd', 'a', 'c']);
    expect(byIsee.map((r) => r.position)).toEqual([1, 2, 3, 4]);
    const byChildren = rankLoanRequests([a, b, c, d], {
      criteria: ['dependent_children', 'isee'],
      iseeMaxCents: null,
      missingIsee: 'exclude',
    });
    expect(ids(byChildren)).toEqual(['c', 'b', 'd', 'a']);
    // b and d are equal on every criterion of the school: they share the position.
    expect(byChildren.map((r) => r.position)).toEqual([1, 2, 2, 4]);
    expect(
      ids(
        rankLoanRequests([a, b, c, d], {
          criteria: ['first_year'],
          iseeMaxCents: null,
          missingIsee: 'exclude',
        }),
      ),
    ).toEqual(['c', 'a', 'b', 'd']);
  });

  it("leaves out who is over the school's ISEE or did not declare it, if the school says so", () => {
    const ranked = rankLoanRequests([a, b, c], {
      criteria: ['isee'],
      iseeMaxCents: 1_000_000,
      missingIsee: 'exclude',
    });
    expect(ranked.map((r) => [r.request.id, r.position, r.reason])).toEqual([
      ['b', 1, null],
      ['c', null, 'isee_missing'],
      ['a', null, 'over_isee'],
    ]);
  });

  it('ranks last who did not declare the ISEE, if the school says so', () => {
    const ranked = rankLoanRequests([a, b, c], {
      criteria: ['isee'],
      iseeMaxCents: 1_000_000,
      missingIsee: 'last',
    });
    expect(ranked.map((r) => [r.request.id, r.position, r.admitted, r.reason])).toEqual([
      ['b', 1, true, null],
      ['c', 2, true, null],
      ['a', null, false, 'over_isee'],
    ]);
  });

  it('checks the criteria, the return day and the due date', () => {
    expect(checkLoanCriteria(['isee', 'submitted_at'])).toEqual({
      ok: true,
      criteria: ['isee', 'submitted_at'],
    });
    expect(checkLoanCriteria(['isee', 'isee'])).toEqual({
      ok: false,
      reason: 'repeated_criterion',
    });
    expect(checkLoanCriteria(['lottery'])).toEqual({ ok: false, reason: 'unknown_criterion' });
    expect(checkLoanCriteria([])).toMatchObject({ ok: true });
    expect(isReturnByDay('06-30')).toBe(true);
    expect(isReturnByDay('02-29')).toBe(false);
    expect(isReturnByDay('13-01')).toBe(false);
    expect(isReturnByDay('6-30')).toBe(false);
    expect(loanDueOn('2026-09-15', '06-30')).toBe('2027-06-30');
    expect(loanDueOn('2027-03-01', '06-30')).toBe('2027-06-30');
    expect(loanDueOn('2027-06-30', '06-30')).toBe('2027-06-30');
  });

  it('lends a copy in a good state once, and takes it back once', () => {
    const copy = {
      condition: 'good' as const,
      retired: false,
      onLoan: false,
      deliveredOn: '2026-09-15',
      dueOn: '2027-06-30',
    };
    expect(checkLoanDelivery(copy)).toEqual({ ok: true });
    expect(checkLoanDelivery({ ...copy, condition: 'damaged' })).toEqual({
      ok: false,
      reason: 'copy_not_lendable',
    });
    expect(checkLoanDelivery({ ...copy, retired: true })).toMatchObject({ ok: false });
    expect(checkLoanDelivery({ ...copy, onLoan: true })).toEqual({
      ok: false,
      reason: 'copy_on_loan',
    });
    expect(checkLoanDelivery({ ...copy, dueOn: '2026-09-01' })).toEqual({
      ok: false,
      reason: 'due_before_delivery',
    });
    expect(
      checkLoanReturn({ deliveredOn: '2026-09-15', returnedOn: null, on: '2027-06-10' }),
    ).toEqual({ ok: true });
    expect(
      checkLoanReturn({ deliveredOn: '2026-09-15', returnedOn: '2027-06-10', on: '2027-06-11' }),
    ).toEqual({ ok: false, reason: 'already_returned' });
    expect(
      checkLoanReturn({ deliveredOn: '2026-09-15', returnedOn: null, on: '2026-09-14' }),
    ).toEqual({ ok: false, reason: 'return_before_delivery' });
    expect(isLoanOverdue({ dueOn: '2027-06-30', returnedOn: null }, '2027-07-01')).toBe(true);
    expect(isLoanOverdue({ dueOn: '2027-06-30', returnedOn: null }, '2027-06-30')).toBe(false);
    expect(isLoanOverdue({ dueOn: '2027-06-30', returnedOn: '2027-07-02' }, '2027-07-05')).toBe(
      false,
    );
  });
});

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

const book = (over: Partial<PublishableAdoption>): PublishableAdoption => ({
  level: 1,
  section: 'A',
  courseId: null,
  courseName: null,
  courseCode: null,
  subjectName: 'Italiano',
  kind: 'confirmation',
  isbn: '9788808182272',
  title: 'Antologia',
  authors: 'Rossi, Bianchi',
  publisher: 'Editrice di prova',
  priceCents: 2550,
  required: true,
  status: 'approved',
  cancelled: false,
  ...over,
});

describe('publicBookLists', () => {
  const books = [
    book({ level: 2, subjectName: 'Storia', title: 'Storia 2' }),
    book({}),
    book({ subjectName: 'Matematica', title: 'Algebra', priceCents: 3000 }),
    book({ title: 'Grammatica', required: false, priceCents: 1000 }),
    book({ title: 'Proposto', status: 'proposed' }),
    book({ title: 'Respinto', status: 'rejected' }),
    book({ title: 'Ritirato', cancelled: true }),
    book({ section: 'B', title: 'Senza prezzo', priceCents: null }),
  ];

  it('groups the approved books by class, in order, with the total of the required ones', () => {
    const lists = publicBookLists(books, DEFAULT_TEXTBOOK_PUBLICATION);
    expect(lists.map((l) => `${l.level}${l.section}`)).toEqual(['1A', '1B', '2A']);
    expect(lists[0]?.books.map((b) => b.title)).toEqual(['Antologia', 'Grammatica', 'Algebra']);
    expect(lists[0]?.totalCents).toBe(2550 + 3000);
    expect(lists[1]?.totalCents).toBe(0);
  });

  it('follows the school: no prices, no recommended books, or nothing at all', () => {
    const noPrices = publicBookLists(books, {
      ...DEFAULT_TEXTBOOK_PUBLICATION,
      showPrices: false,
      showRecommended: false,
    });
    expect(noPrices[0]?.books.map((b) => b.title)).toEqual(['Antologia', 'Algebra']);
    expect(noPrices.every((l) => l.totalCents === null)).toBe(true);
    expect(noPrices.flatMap((l) => l.books).every((b) => b.priceCents === null)).toBe(true);
    expect(publicBookLists(books, { ...DEFAULT_TEXTBOOK_PUBLICATION, published: false })).toEqual(
      [],
    );
  });
});

describe('adoptionsCsv', () => {
  it('writes one row per adopted book with the school code, the decimal comma and Sì/No', () => {
    const csv = adoptionsCsv(
      'RMIS00100X',
      [
        book({ kind: 'new_adoption', courseName: 'Liceo scientifico', courseCode: 'LI02' }),
        book({ title: 'Proposto', status: 'proposed' }),
        book({ title: 'Grammatica', required: false, priceCents: null }),
      ],
      'semicolon',
    );
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual([...TEXTBOOK_EXPORT_HEADER]);
    expect(rows).toHaveLength(3);
    // The class without a course first, then the one of the course.
    expect(rows[1]?.slice(8)).toEqual(['Grammatica', 'Editrice di prova', '', 'No', 'No', 'Sì']);
    expect(rows[2]).toEqual([
      'RMIS00100X',
      '1',
      'A',
      'LI02',
      'Liceo scientifico',
      'Italiano',
      '9788808182272',
      'Rossi, Bianchi',
      'Antologia',
      'Editrice di prova',
      '25,50',
      'Sì',
      'Sì',
      'No',
    ]);
  });

  it('uses the separator the school chose', () => {
    const csv = adoptionsCsv('RMIS00100X', [book({})], 'comma');
    expect(csv.split('\r\n')[1]).toContain('"Rossi, Bianchi"');
    expect(csv.split('\r\n')[1]).toContain('"25,50"');
    expect(adoptionsCsv('RMIS00100X', [book({})], 'tab').split('\r\n')[0]).toContain(
      'Codice scuola\tAnno di corso',
    );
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
    // A section of the infanzia has no year of course, so no cap (ORD-2).
    expect(capOfLevel([29_400, 0, 32_000, 0, 0], null)).toBeNull();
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
