import { describe, expect, it } from 'vitest';
import {
  booksCost,
  capOfLevel,
  checkAdoptionDecision,
  checkLoanCriteria,
  checkLoanDelivery,
  checkLoanReturn,
  DEFAULT_TEXTBOOK_LOAN_POLICY,
  isLoanOverdue,
  isReturnByDay,
  loanDueOn,
  normalizeIsbn,
  rankLoanRequests,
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
    });
    expect(ids(byChildren)).toEqual(['c', 'b', 'd', 'a']);
    // b and d are equal on every criterion of the school: they share the position.
    expect(byChildren.map((r) => r.position)).toEqual([1, 2, 2, 4]);
    expect(
      ids(rankLoanRequests([a, b, c, d], { criteria: ['first_year'], iseeMaxCents: null })),
    ).toEqual(['c', 'a', 'b', 'd']);
  });

  it("leaves out who is over the school's ISEE or did not declare it", () => {
    const ranked = rankLoanRequests([a, b, c], { criteria: ['isee'], iseeMaxCents: 1_000_000 });
    expect(ranked.map((r) => [r.request.id, r.position, r.reason])).toEqual([
      ['b', 1, null],
      ['c', null, 'isee_missing'],
      ['a', null, 'over_isee'],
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
