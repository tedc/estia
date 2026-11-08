import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import {
  adoptionsCsv,
  booksCost,
  capOfLevel,
  checkAdoptionDecision,
  DEFAULT_TEXTBOOK_PUBLICATION,
  normalizeIsbn,
  type PublishableAdoption,
  publicBookLists,
  TEXTBOOK_EXPORT_HEADER,
} from './textbooks';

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
    expect(capOfLevel([], 3)).toBeNull();
  });
});
