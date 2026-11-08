import { qrEncode, qrRows } from '@registro/domain';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { euroText } from '../common/pdf';
import { paymentNoticePdf, paymentReceiptPdf } from './payment-documents-pdf';

const payload = 'PAGOPA|002|301000000000123456|80012345678|125050';
const encoded = qrEncode(payload, { errorCorrection: 'M', minVersion: 4 });
if (!encoded.ok) throw new Error('QR not encoded');

const creditor = {
  name: 'Istituto di Istruzione Superiore «Galilei» di Prova',
  taxCode: '80012345678',
  cbillCode: 'AB12C',
  info: 'Ufficio contabilità, tel. 06 0000000',
};
const debtor = { name: 'Anna Bianchi', taxCode: 'BNCNNA10H52H501X' };

describe('printable pagoPA documents', () => {
  it('prints the notice on one A4 page, also with a long object and odd characters', async () => {
    const bytes = await paymentNoticePdf({
      id: 'pnt_1',
      creditor,
      debtor: { ...debtor, name: 'Zoë Łukasiewicz' },
      description: `Viaggio d’istruzione a Napoli, acconto ${'molto lungo '.repeat(8)}`,
      amountCents: 125050,
      dueOn: '2099-06-30',
      noticeCode: '301000000000123456',
      iuv: '01000000000123456',
      qrPayload: payload,
      qrRows: qrRows(encoded.code),
      issuedAt: '2026-11-08T09:00:00.000Z',
    });
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe('Avviso di pagamento 301000000000123456');
  });

  it('prints the receipt, without the codice fiscale of a school that has not set it', async () => {
    const bytes = await paymentReceiptPdf({
      id: 'pnt_1',
      creditor: { ...creditor, taxCode: null, cbillCode: null, info: null },
      debtor,
      description: 'Contributo volontario 2026/27',
      amountCents: 5000,
      noticeCode: '301000000000123456',
      iuv: '01000000000123456',
      paidAt: '2026-11-08T09:00:00.000Z',
      paymentReference: 'FAKE-1',
      recordedAt: '2026-11-08T09:00:01.000Z',
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });

  it('writes euro the Italian way', () => {
    expect(euroText(125050)).toBe('1.250,50 €');
    expect(euroText(5)).toBe('0,05 €');
  });
});
