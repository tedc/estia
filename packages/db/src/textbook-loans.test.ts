import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import {
  schools,
  textbookAids,
  textbookCopies,
  textbookLoanRequests,
  textbookLoans,
} from './schema';
import { withTenant } from './tenant';

/** Books on loan (comodato d'uso, TXT-3): copies, requests, loans and aids of each school. */
describe.skipIf(!HAS_TEST_DATABASE)('books on loan', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const copy = (school: SeededSchool, inventoryNumber = 'INV-1') => ({
    id: newId('textbookCopy'),
    schoolId: school.school.id,
    isbn: '9788808182272',
    title: 'Arte nel tempo, vol. 2',
    inventoryNumber,
    recordedBy: school.teacher.id,
  });
  const loan = (school: SeededSchool, copyId: string) => ({
    id: newId('textbookLoan'),
    schoolId: school.school.id,
    copyId,
    studentId: school.student.id,
    schoolYearId: school.year.id,
    deliveredOn: '2026-09-15',
    conditionOut: 'good' as const,
    dueOn: '2027-06-30',
    deliveredBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's copies to itself, one inventory number each, never deleted", async () => {
    const c = copy(a);
    expect(await run((tx) => tx.insert(textbookCopies).values(c))).toBe('no error');
    expect(await run((tx) => tx.insert(textbookCopies).values(copy(a)))).toMatch(
      /textbook_copies_inventory_unique/,
    );
    expect(
      await run((tx) => tx.insert(textbookCopies).values({ ...copy(a, 'INV-2'), isbn: '123' })),
    ).toMatch(/textbook_copies_isbn_check/);
    expect(
      await run((tx) =>
        tx.update(textbookCopies).set({ condition: 'worn' }).where(eq(textbookCopies.id, c.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(textbookCopies).set({ title: 'Altro' }).where(eq(textbookCopies.id, c.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(textbookCopies).where(eq(textbookCopies.id, c.id)))).toMatch(
      /permission denied/,
    );
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(textbookCopies),
    );
    expect(seen).toEqual([]);
  });

  it('lends a copy once at a time, only to a student of its own school', async () => {
    const c = copy(a, 'INV-10');
    await run((tx) => tx.insert(textbookCopies).values(c));
    const first = loan(a, c.id);
    expect(await run((tx) => tx.insert(textbookLoans).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(textbookLoans).values(loan(a, c.id)))).toMatch(
      /textbook_loans_open_unique/,
    );
    expect(
      await run((tx) =>
        tx.insert(textbookLoans).values({ ...loan(a, c.id), studentId: b.student.id }),
      ),
    ).toMatch(/textbook_loans_student_fk|textbook_loans_open_unique/);
    expect(
      await run((tx) =>
        tx
          .update(textbookLoans)
          .set({ returnedOn: '2027-06-10' })
          .where(eq(textbookLoans.id, first.id)),
      ),
    ).toMatch(/textbook_loans_return_check/);
    expect(
      await run((tx) =>
        tx
          .update(textbookLoans)
          .set({ returnedOn: '2027-06-10', conditionIn: 'worn', returnedRecordedBy: a.teacher.id })
          .where(eq(textbookLoans.id, first.id)),
      ),
    ).toBe('no error');
    // Back in the stock: it may go out again.
    expect(await run((tx) => tx.insert(textbookLoans).values(loan(a, c.id)))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(textbookLoans).set({ dueOn: '2028-06-30' }).where(eq(textbookLoans.id, first.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('keeps one live request per student and year, and the aids only appended', async () => {
    const request = {
      id: newId('textbookLoanRequest'),
      schoolId: a.school.id,
      studentId: a.student.id,
      schoolYearId: a.year.id,
      iseeCents: 900_000,
      submittedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(textbookLoanRequests).values(request))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(textbookLoanRequests).values({ ...request, id: newId('textbookLoanRequest') }),
      ),
    ).toMatch(/textbook_loan_requests_unique/);
    expect(
      await run((tx) =>
        tx
          .update(textbookLoanRequests)
          .set({ status: 'granted' })
          .where(eq(textbookLoanRequests.id, request.id)),
      ),
    ).toMatch(/textbook_loan_requests_decision_check/);
    expect(
      await run((tx) =>
        tx
          .update(textbookLoanRequests)
          .set({ iseeCents: 1 })
          .where(eq(textbookLoanRequests.id, request.id)),
      ),
    ).toMatch(/permission denied/);
    const aid = {
      id: newId('textbookAid'),
      schoolId: a.school.id,
      studentId: a.student.id,
      schoolYearId: a.year.id,
      kind: 'voucher' as const,
      amountCents: 15_000,
      source: 'Comune, buono libri',
      receivedOn: '2026-10-01',
      recordedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(textbookAids).values(aid))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(textbookAids).set({ amountCents: 1 }).where(eq(textbookAids.id, aid.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.insert(textbookAids).values({ ...aid, id: newId('textbookAid'), amountCents: 0 }),
      ),
    ).toMatch(/textbook_aids_amount_check/);
  });

  it('lets the school change how it lends its books', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            textbookLoanCriteria: ['dependent_children', 'isee'],
            textbookLoanIseeMaxCents: 1_500_000,
            textbookLoanMissingIsee: 'last',
            textbookLoanReturnBy: '07-15',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ textbookLoanReturnBy: '13-40' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_textbook_loan_check/);
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ textbookLoanMissingIsee: 'somewhere' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_textbook_loan_check/);
  });
});
