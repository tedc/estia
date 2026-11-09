import { describe, expect, it } from 'vitest';
import {
  checkDebtor,
  checkNoticeCancellation,
  checkRefund,
  DEFAULT_REFUND_POLICY,
  instalmentDescription,
  iuvWithCheckDigits,
  noticeCodeOf,
  orphanPositions,
  paymentCallbackSignature,
  paymentStatus,
  paymentSummary,
  studentPaymentState,
  verifyPaymentCallback,
} from './payments';

describe('checkDebtor', () => {
  it('wants a codice fiscale, normalized', () => {
    expect(checkDebtor(null)).toEqual({ ok: false, reason: 'debtor_tax_code_missing' });
    expect(checkDebtor('  ')).toEqual({ ok: false, reason: 'debtor_tax_code_missing' });
    expect(checkDebtor('ABC')).toEqual({ ok: false, reason: 'debtor_tax_code_invalid' });
    expect(checkDebtor('rssmra85t10a562s')).toEqual({ ok: true, taxCode: 'RSSMRA85T10A562S' });
  });
});

describe('paymentStatus', () => {
  const notice = { paid: false, cancelled: false, dueOn: '2026-11-30' };
  it('is to pay until the due date, then expired', () => {
    expect(paymentStatus(notice, '2026-11-30')).toBe('to_pay');
    expect(paymentStatus(notice, '2026-12-01')).toBe('expired');
  });
  it('keeps paid and cancelled as recorded', () => {
    expect(paymentStatus({ ...notice, paid: true }, '2027-01-01')).toBe('paid');
    expect(paymentStatus({ ...notice, cancelled: true }, '2026-11-01')).toBe('cancelled');
    expect(paymentStatus({ ...notice, paid: true, refunded: true }, '2027-01-01')).toBe('refunded');
  });
});

describe('checkNoticeCancellation', () => {
  it('refuses paid and cancelled notices', () => {
    expect(checkNoticeCancellation('to_pay')).toEqual({ ok: true });
    expect(checkNoticeCancellation('expired')).toEqual({ ok: true });
    expect(checkNoticeCancellation('paid')).toEqual({ ok: false, reason: 'notice_paid' });
    expect(checkNoticeCancellation('cancelled')).toEqual({ ok: false, reason: 'notice_cancelled' });
    expect(checkNoticeCancellation('refunded')).toEqual({ ok: false, reason: 'notice_paid' });
  });
});

describe('paymentSummary', () => {
  it('counts by status and sums what is collected and outstanding', () => {
    expect(
      paymentSummary([
        { status: 'paid', amountCents: 1500 },
        { status: 'to_pay', amountCents: 1500 },
        { status: 'expired', amountCents: 1000 },
        { status: 'cancelled', amountCents: 1500 },
      ]),
    ).toEqual({
      counts: { to_pay: 1, paid: 1, expired: 1, cancelled: 1, refunded: 0 },
      outstandingCents: 2500,
      paidCents: 1500,
      refundedCents: 0,
    });
  });

  it('keeps a refunded notice among the collected, with what was given back', () => {
    expect(
      paymentSummary([
        { status: 'paid', amountCents: 5000 },
        { status: 'refunded', amountCents: 5000, refund: { amountCents: 3000 } },
        { status: 'refunded', amountCents: 2000 },
      ]),
    ).toEqual({
      counts: { to_pay: 0, paid: 1, expired: 0, cancelled: 0, refunded: 2 },
      outstandingCents: 0,
      paidCents: 12000,
      refundedCents: 5000,
    });
  });
});

describe('checkRefund', () => {
  const paid = { status: 'paid' as const, amountCents: 5000, paidOn: '2026-11-02' };
  const today = '2026-11-08';
  const on = { refundedOn: '2026-11-05' };

  it('refunds a paid notice once, by default for the whole amount', () => {
    expect(checkRefund(paid, on, today, DEFAULT_REFUND_POLICY)).toEqual({
      ok: true,
      amountCents: 5000,
    });
    expect(checkRefund({ ...paid, status: 'refunded' }, on, today, DEFAULT_REFUND_POLICY)).toEqual({
      ok: false,
      reason: 'notice_refunded',
    });
    for (const status of ['to_pay', 'expired'] as const)
      expect(
        checkRefund({ status, amountCents: 5000, paidOn: null }, on, today, DEFAULT_REFUND_POLICY),
      ).toEqual({ ok: false, reason: 'notice_not_paid' });
    expect(
      checkRefund({ ...paid, status: 'cancelled', paidOn: null }, on, today, DEFAULT_REFUND_POLICY),
    ).toEqual({ ok: false, reason: 'notice_cancelled' });
  });

  it('wants a day between the payment and today, and no more than was paid', () => {
    const check = (refund: Parameters<typeof checkRefund>[1]) =>
      checkRefund(paid, refund, today, DEFAULT_REFUND_POLICY);
    expect(check({ refundedOn: '2026-11-09' })).toEqual({ ok: false, reason: 'refund_in_future' });
    expect(check({ refundedOn: '2026-11-01' })).toEqual({
      ok: false,
      reason: 'refund_before_payment',
    });
    expect(check({ refundedOn: '2026-11-02' }).ok).toBe(true);
    expect(check({ ...on, amountCents: 5001 })).toEqual({
      ok: false,
      reason: 'refund_amount_too_high',
    });
    expect(check({ ...on, amountCents: 3000 })).toEqual({ ok: true, amountCents: 3000 });
  });

  it('follows the school: partial refunds and the transfer reference', () => {
    const strict = { partialAllowed: false, transferReferenceRequired: true };
    expect(checkRefund(paid, { ...on, amountCents: 3000 }, today, strict)).toEqual({
      ok: false,
      reason: 'partial_refund_not_allowed',
    });
    expect(checkRefund(paid, { ...on, reference: '  ' }, today, strict)).toEqual({
      ok: false,
      reason: 'transfer_reference_required',
    });
    expect(checkRefund(paid, { ...on, reference: 'TRN-0001' }, today, strict)).toEqual({
      ok: true,
      amountCents: 5000,
    });
  });
});

describe('iuvWithCheckDigits', () => {
  it('appends the remainder by 93 of the aux digit, segregation code and base', () => {
    const iuv = iuvWithCheckDigits('99', '0000000000001');
    expect(iuv).toBe(`990000000000001${(3990000000000001n % 93n).toString().padStart(2, '0')}`);
    expect(iuv).toHaveLength(17);
    expect(noticeCodeOf(iuv as string)).toMatch(/^399\d{15}$/);
    expect(iuvWithCheckDigits('9', '1')).toBeNull();
  });
});

describe('payment callbacks and orphan positions', () => {
  const callback = {
    schoolId: 'sch_a',
    iuv: '991234567890123',
    paidAt: '2026-10-21T10:00:00.000Z',
    paymentReference: 'RCP-1',
  };

  it('verifies the signature of the partner, and nothing else', () => {
    const signature = paymentCallbackSignature('segreto-condiviso', callback);
    expect(verifyPaymentCallback('segreto-condiviso', callback, signature)).toBe(true);
    expect(verifyPaymentCallback('altro', callback, signature)).toBe(false);
    expect(
      verifyPaymentCallback('segreto-condiviso', { ...callback, iuv: '99000' }, signature),
    ).toBe(false);
    expect(verifyPaymentCallback('segreto-condiviso', callback, 'zz')).toBe(false);
  });

  it('finds the positions the registro does not know', () => {
    expect(
      orphanPositions([{ reference: 'pay_a' }, { reference: 'pay_b' }], new Set(['pay_a'])),
    ).toEqual([{ reference: 'pay_b' }]);
  });
});

describe('instalments', () => {
  it('names the instalment in the causale, within 140 characters', () => {
    expect(instalmentDescription('Viaggio a Vienna', 'acconto')).toBe('Viaggio a Vienna – acconto');
    expect(instalmentDescription('x'.repeat(140), 'saldo')).toHaveLength(140);
  });

  it('tells a student paid, partly paid or to pay', () => {
    expect(studentPaymentState([{ status: 'paid' }, { status: 'to_pay' }])).toBe('partial');
    expect(studentPaymentState([{ status: 'paid' }, { status: 'cancelled' }])).toBe('paid');
    expect(studentPaymentState([{ status: 'expired' }])).toBe('to_pay');
    expect(studentPaymentState([{ status: 'cancelled' }])).toBe('none');
    expect(studentPaymentState([{ status: 'refunded' }, { status: 'paid' }])).toBe('paid');
  });
});
