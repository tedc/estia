import { qrEncode, qrRows } from '@registro/domain';
import { describe, expect, it } from 'vitest';
import { expectAccessiblePdf, readAloud } from '../../test/pdf-ua';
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
  it('prints the notice on one A4 page, tagged, with a long object and odd characters', async () => {
    const bytes = await paymentNoticePdf({
      id: 'pnt_1',
      creditor,
      debtor: { ...debtor, name: 'Ștefan Łukasz Đặng' },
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
    const report = expectAccessiblePdf(bytes, 'Avviso di pagamento 301000000000123456');
    expect(report.pageCount).toBe(1);
    expect(report.text).toContain('Ștefan Łukasz Đặng');
    expect(report.text).not.toContain('?tefan');
    // The QR code is a figure with its alternative text.
    expect(report.figureAlts).toHaveLength(1);
    expect(report.figureAlts[0]).toContain('Codice QR dell’avviso 3010 0000 0000 1234 56');
    // Each column is a section with its heading, read whole: creditor, then recipient.
    const read = readAloud(report);
    const creditorAt = read.indexOf('ENTE CREDITORE');
    const creditorInfo = read.indexOf('Ufficio contabilità');
    const debtorAt = read.indexOf('DESTINATARIO AVVISO');
    const debtorName = read.indexOf('Ștefan Łukasz Đặng');
    expect(creditorAt).toBeGreaterThanOrEqual(0);
    expect(creditorAt).toBeLessThan(creditorInfo);
    expect(creditorInfo).toBeLessThan(debtorAt);
    expect(debtorAt).toBeLessThan(debtorName);
    expect(read.indexOf('Sul sito o con le app')).toBeLessThan(read.indexOf('Con l’app IO'));
    expect(read.indexOf('Con l’app IO')).toBeLessThan(read.indexOf('Sul territorio'));
    const headings = report.reading.filter((l) => l.type === 'H2').map((l) => l.text);
    expect(headings).toEqual([
      'ENTE CREDITORE',
      'DESTINATARIO AVVISO',
      'QUANTO E QUANDO PAGARE?',
      'DOVE PAGARE?',
      'BANCHE E ALTRI CANALI',
    ]);
    expect(report.structTypes.filter((t) => t === 'Sect').length).toBeGreaterThanOrEqual(7);
  });

  it('prints the receipt, without the codice fiscale of a school that has not set it', async () => {
    const bytes = await paymentReceiptPdf({
      id: 'pnt_1',
      creditor: { ...creditor, taxCode: null, cbillCode: null, info: null },
      debtor: { ...debtor, name: 'Zoë Łukasiewicz' },
      description: 'Contributo volontario 2026/27',
      amountCents: 5000,
      noticeCode: '301000000000123456',
      iuv: '01000000000123456',
      paidAt: '2026-11-08T09:00:00.000Z',
      paymentReference: 'FAKE-1',
      recordedAt: '2026-11-08T09:00:01.000Z',
    });
    const report = expectAccessiblePdf(bytes, 'Ricevuta di pagamento 301000000000123456');
    expect(report.pageCount).toBe(1);
    expect(report.text).toContain('Zoë Łukasiewicz');
    // The data are a table: each label is the header of its row.
    expect(report.structTypes).toEqual(expect.arrayContaining(['Table', 'TR', 'TH', 'TD']));
    expect(report.headerScopes).toHaveLength(9);
    expect(new Set(report.headerScopes)).toEqual(new Set(['Row']));
    const read = readAloud(report);
    expect(read.indexOf('Pagamento di')).toBeLessThan(read.indexOf('Zoë Łukasiewicz'));
  });

  it('writes euro the Italian way', () => {
    expect(euroText(125050)).toBe('1.250,50 €');
    expect(euroText(5)).toBe('0,05 €');
  });
});
