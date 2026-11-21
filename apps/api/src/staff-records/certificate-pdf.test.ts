import { describe, expect, it } from 'vitest';
import { expectAccessiblePdf, readAloud } from '../../test/pdf-ua';
import { type CertificateContent, certificatePdf, serviceSentence } from './certificate-pdf';

describe('serviceSentence', () => {
  it('does not certify current service when the last period has ended', () => {
    const s = serviceSentence('Anna Rossi', [{ to: '2025-06-30' }], '2025-11-08');
    expect(s).toContain('ha prestato servizio');
    expect(s).not.toContain('presta servizio');
  });

  it('says the person serves when the only period is open', () => {
    expect(serviceSentence('Anna Rossi', [{ to: null }], '2025-11-08')).toBe(
      'Si certifica che Anna Rossi presta servizio presso questa istituzione scolastica nel periodo seguente:',
    );
  });

  it('says served and serves when the last of several periods ends after the issue', () => {
    const s = serviceSentence(
      'Anna Rossi',
      [{ to: '2024-06-30' }, { to: '2026-06-30' }],
      '2025-11-08',
    );
    expect(s).toContain('ha prestato e presta servizio');
    expect(s).toContain('nei periodi seguenti');
  });

  it('with several ended periods, says only served', () => {
    const s = serviceSentence(
      'Anna Rossi',
      [{ to: '2024-06-30' }, { to: '2025-06-30' }],
      '2025-11-08',
    );
    expect(s).toContain('ha prestato servizio presso');
  });
});

const content: CertificateContent = {
  school: { name: 'Istituto «Galilei» di Prova', ministryCode: 'FIIS00000A' },
  person: { displayName: 'Ștefan Łukasz Đặng', taxCode: 'DNGSFN80A01H501X' },
  kind: 'service',
  form: 'paper',
  title: 'Certificato di servizio',
  periods: [
    {
      from: '2020-09-01',
      to: '2021-06-30',
      qualification: 'teacher',
      employmentKind: 'fixed_term_june',
      competitionClass: 'A022',
      weeklyMinutes: 1080,
      partTimePercent: 100,
    },
    {
      from: '2021-09-01',
      to: null,
      qualification: 'teacher',
      employmentKind: 'permanent',
      competitionClass: 'A022',
      weeklyMinutes: 1080,
      partTimePercent: 100,
    },
  ],
  includeHours: true,
  body: null,
  purpose: 'mobilità',
  issuedOn: '2026-11-08',
  protocolSignature: '0000123/2026',
  signer: { role: 'principal', name: 'Giulia Verdi' },
  signatureNote: null,
};

describe('the PDF of a certificate (A11Y-15)', () => {
  it('is tagged, with the periods as a list and the name as written', async () => {
    const bytes = await certificatePdf(content);
    const report = expectAccessiblePdf(bytes, 'Certificato di servizio, Ștefan Łukasz Đặng');
    expect(report.text).toContain('Ștefan Łukasz Đặng');
    expect(report.text).not.toContain('?tefan');
    expect(report.reading.find((l) => l.type === 'H1')?.text).toBe('CERTIFICATO DI SERVIZIO');
    expect(report.reading.filter((l) => l.type === 'LBody')).toHaveLength(2);
    // The same content gives the same bytes: a paper certificate printed again reads the same.
    expect(Buffer.from(await certificatePdf(content)).equals(Buffer.from(bytes))).toBe(true);
    const read = readAloud(report);
    expect(read.indexOf('08/11/2026')).toBeLessThan(read.indexOf('Il Dirigente Scolastico'));
  });

  it('prints a declaration, its paragraphs and the words in place of the signature', async () => {
    const report = expectAccessiblePdf(
      await certificatePdf({
        ...content,
        kind: 'declaration',
        form: 'digital',
        title: 'Dichiarazione',
        periods: [],
        body: 'Si dichiara che Ștefan Łukasz Đặng ha partecipato al corso.\n\nCon osservanza.',
        signatureNote: 'Firmato digitalmente ai sensi del CAD',
      }),
      'Dichiarazione, Ștefan Łukasz Đặng',
    );
    expect(report.text).toContain('ha partecipato al corso');
    expect(report.text).toContain('Firmato digitalmente');
  });
});
