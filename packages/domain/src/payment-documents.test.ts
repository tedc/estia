import { describe, expect, it } from 'vitest';
import {
  checkCbillCode,
  checkCreditorTaxCode,
  creditorOf,
  DEFAULT_CREDITOR_SETTINGS,
  formatNoticeCode,
  pagoPaQrPayload,
} from './payment-documents';

describe('pagoPA notice', () => {
  it('needs the codice fiscale of the school before printing', () => {
    expect(creditorOf(DEFAULT_CREDITOR_SETTINGS, 'Liceo Galilei')).toEqual({
      ok: false,
      reason: 'creditor_missing',
    });
  });

  it('prints the school name unless the school chose another', () => {
    const settings = { ...DEFAULT_CREDITOR_SETTINGS, creditorTaxCode: '80012345678' };
    expect(creditorOf(settings, 'Liceo Galilei')).toEqual({
      ok: true,
      creditor: { name: 'Liceo Galilei', taxCode: '80012345678', cbillCode: null, info: null },
    });
    const named = { ...settings, creditorName: 'IIS Galileo Galilei', cbillCode: 'AB12C' };
    expect(creditorOf(named, 'Liceo Galilei')).toMatchObject({
      creditor: { name: 'IIS Galileo Galilei', cbillCode: 'AB12C' },
    });
  });

  it('checks the codice fiscale of the school and the CBILL code', () => {
    expect(checkCreditorTaxCode(' 800 1234 5678 ')).toEqual({ ok: true, taxCode: '80012345678' });
    expect(checkCreditorTaxCode('8001234567')).toEqual({
      ok: false,
      reason: 'creditor_tax_code_invalid',
    });
    expect(checkCreditorTaxCode('RSSMRA80A01H501U').ok).toBe(false);
    expect(checkCbillCode('ab12c')).toEqual({ ok: true, cbillCode: 'AB12C' });
    expect(checkCbillCode('AB-12').ok).toBe(false);
  });

  it('writes the QR content of the pagoPA specifications', () => {
    expect(
      pagoPaQrPayload({
        noticeCode: '301000000000123456',
        creditorTaxCode: '80012345678',
        amountCents: 5000,
      }),
    ).toBe('PAGOPA|002|301000000000123456|80012345678|5000');
  });

  it('groups the notice code by four digits', () => {
    expect(formatNoticeCode('301000000000123456')).toBe('3010 0000 0000 1234 56');
  });
});
