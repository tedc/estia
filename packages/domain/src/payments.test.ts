import { describe, expect, it } from 'vitest';
import {
  checkDebtor,
  checkNoticeCancellation,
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
  });
});

describe('checkNoticeCancellation', () => {
  it('refuses paid and cancelled notices', () => {
    expect(checkNoticeCancellation('to_pay')).toEqual({ ok: true });
    expect(checkNoticeCancellation('expired')).toEqual({ ok: true });
    expect(checkNoticeCancellation('paid')).toEqual({ ok: false, reason: 'notice_paid' });
    expect(checkNoticeCancellation('cancelled')).toEqual({ ok: false, reason: 'notice_cancelled' });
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
      counts: { to_pay: 1, paid: 1, expired: 1, cancelled: 1 },
      outstandingCents: 2500,
      paidCents: 1500,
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
  });
});
