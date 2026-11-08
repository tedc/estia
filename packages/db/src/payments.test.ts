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
import { paymentNotices } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('payment notices', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  let counter = 0;
  const notice = (extra: Record<string, unknown> = {}) => {
    counter += 1;
    const iuv = `99${String(counter).padStart(15, '0')}`;
    return {
      id: newId('paymentNotice'),
      schoolId: a.school.id,
      studentId: a.student.id,
      classGroupId: a.classGroup.id,
      purpose: 'contribution' as const,
      description: 'Contributo volontario 2026/27',
      amountCents: 5000,
      dueOn: '2026-11-30',
      gateway: 'fake',
      iuv,
      noticeCode: `3${iuv}`,
      createdBy: a.teacher.id,
      ...extra,
    };
  };
  const paid = {
    paidAt: new Date('2026-11-02T10:00:00Z'),
    paymentReference: 'FAKE-RECEIPT-1',
    paymentRecordedAt: new Date(),
  };
  const cancellation = () => ({
    cancelledAt: new Date(),
    cancelledBy: a.teacher.id,
    cancellationReason: 'Emesso per errore',
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants an amount, a short causale, a notice code and a unique IUV', async () => {
    const insert = (extra: Record<string, unknown>) =>
      run((tx) => tx.insert(paymentNotices).values(notice(extra)));
    expect(await insert({ amountCents: 0 })).toMatch(/payment_notices_amount_check/);
    expect(await insert({ description: 'x'.repeat(141) })).toMatch(
      /payment_notices_description_check/,
    );
    expect(await insert({ noticeCode: '12345' })).toMatch(/payment_notices_notice_code_check/);
    expect(await insert({ paidAt: new Date() })).toMatch(/payment_notices_payment_check/);
    const first = notice();
    expect(await run((tx) => tx.insert(paymentNotices).values(first))).toBe('no error');
    expect(await insert({ iuv: first.iuv })).toMatch(/payment_notices_iuv_unique/);
  });

  it('is paid once, never changed, cancelled only while unpaid, never deleted', async () => {
    const row = notice();
    await run((tx) => tx.insert(paymentNotices).values(row));
    const update = (values: Record<string, unknown>, id = row.id) =>
      run((tx) => tx.update(paymentNotices).set(values).where(eq(paymentNotices.id, id)));
    expect(await update({ paidAt: new Date() })).toMatch(/payment_notices_payment_check/);
    expect(await update(paid)).toBe('no error');
    expect(await update({ ...paid, paymentReference: 'ALTRO' })).toMatch(
      /payment notice already paid/,
    );
    expect(await update(cancellation())).toMatch(/payment notice already paid/);
    expect(await update({ amountCents: 1 })).toMatch(/permission denied/);

    const cancelled = notice();
    await run((tx) => tx.insert(paymentNotices).values(cancelled));
    expect(await update(cancellation(), cancelled.id)).toBe('no error');
    expect(await update(paid, cancelled.id)).toMatch(/payment notice cancelled/);
    expect(
      await run((tx) => tx.delete(paymentNotices).where(eq(paymentNotices.id, cancelled.id))),
    ).toMatch(/permission denied/);
  });

  it('is refunded once, only after it was paid, and the payment stays (PAG-6)', async () => {
    const row = notice();
    await run((tx) => tx.insert(paymentNotices).values(row));
    const update = (values: Record<string, unknown>) =>
      run((tx) => tx.update(paymentNotices).set(values).where(eq(paymentNotices.id, row.id)));
    const refund = (extra: Record<string, unknown> = {}) => ({
      refundedAt: new Date(),
      refundedOn: '2026-11-05',
      refundedBy: a.teacher.id,
      refundReason: 'Viaggio annullato dalla scuola',
      refundAmountCents: 5000,
      ...extra,
    });
    expect(await update(refund())).toMatch(/payment_notices_refund_check/);
    expect(await update(paid)).toBe('no error');
    expect(await update(refund({ refundAmountCents: 5001 }))).toMatch(
      /payment_notices_refund_check/,
    );
    expect(await update(refund({ refundedOn: '2026-11-01' }))).toMatch(
      /payment_notices_refund_check/,
    );
    expect(await update(refund({ refundReason: ' ' }))).toMatch(/payment_notices_refund_check/);
    expect(await update({ refundedAt: new Date() })).toMatch(/payment_notices_refund_check/);
    expect(await update({ ...refund(), paymentReference: 'ALTRO' })).toMatch(
      /payment notice already paid/,
    );
    expect(await update(refund({ refundAmountCents: 3000, refundReference: 'TRN-1' }))).toBe(
      'no error',
    );
    expect(await update(refund())).toMatch(/payment notice already refunded/);
    expect(await update(cancellation())).toMatch(/payment notice already refunded/);
    const [stored] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(paymentNotices).where(eq(paymentNotices.id, row.id)),
    );
    expect(stored).toMatchObject({
      paymentReference: paid.paymentReference,
      refundAmountCents: 3000,
    });
  });

  it('stays inside its school', async () => {
    const rows = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(paymentNotices),
    );
    expect(rows).toEqual([]);
    expect(
      await run(
        (tx) =>
          tx
            .insert(paymentNotices)
            .values(notice({ schoolId: b.school.id, classGroupId: b.classGroup.id })),
        () => b,
      ),
    ).toMatch(/payment_notices_student_fk/);
  });
});
