import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { expectAccessiblePdf } from '../../test/pdf-ua';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

// The printable notice (avviso pagoPA, «Avviso di pagamento» of the PagoPA specifications) as a PDF
// with the data of the creditor (name and codice fiscale of the school, a setting of the presidenza),
// the debtor, the codice avviso, amount, due date and the QR code
// `PAGOPA|002|<codice avviso>|<CF ente>|<importo in centesimi>`; and the receipt of a paid notice.
// `?format=json` gives the same data, so tests and the web app read them without parsing a PDF.
describe.skipIf(!HAS_TEST_DATABASE)('printable notice and receipt (PAG-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: { userId: string; client: Client };
  let mother: { userId: string; client: Client };
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    mother = await addMember(s, 'guardian', 'Mamma Bianchi');
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    ids.anna = await created(
      s.secretary.post('/students', {
        givenName: 'Anna',
        familyName: 'Bianchi',
        taxCode: 'BNCNNA10H52H501X',
        birthDate: '2010-06-12',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.anna,
        classGroupId: s.otherClassId,
        startsOn: '2026-09-15',
      }),
    );
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.anna,
        userId: mother.userId,
        relationship: 'mother',
      }),
    );
    const issued = await dsga.client.post('/payment-notices', {
      recipients: { kind: 'student', studentId: ids.anna },
      purpose: 'contribution',
      description: 'Contributo volontario 2026/27',
      amountCents: 5000,
      dueOn: '2099-06-30',
    });
    ids.notice = issued.json().ids[0];
  });

  afterAll(async () => {
    await h?.close();
  });

  it('prints the notice with the creditor, the codice avviso and the QR code', async () => {
    expect(error(await dsga.client.get(`/payment-notices/${ids.notice}/document`))).toEqual([
      422,
      'creditor_missing',
    ]);
    await created(
      dsga.client.post('/school/payment-settings', {
        creditorName: 'Istituto di Istruzione Superiore di Prova',
        creditorTaxCode: '80012345678',
      }),
    );
    // The family of the student, and the office: nobody else.
    expect(error(await s.parent.client.get(`/payment-notices/${ids.notice}/document`))).toEqual([
      403,
      'not_your_student',
    ]);
    const data = (
      await mother.client.get(`/payment-notices/${ids.notice}/document?format=json`)
    ).json();
    expect(data).toMatchObject({
      creditor: { name: 'Istituto di Istruzione Superiore di Prova', taxCode: '80012345678' },
      debtor: { name: 'Anna Bianchi', taxCode: 'BNCNNA10H52H501X' },
      amountCents: 5000,
      dueOn: '2099-06-30',
      noticeCode: expect.stringMatching(/^\d{18}$/),
    });
    expect(data.qrPayload).toBe(`PAGOPA|002|${data.noticeCode}|80012345678|5000`);
    const pdf = await mother.client.get(`/payment-notices/${ids.notice}/document`);
    expect(pdf.headers['content-type']).toMatch(/application\/pdf/);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    // Tagged, in Italian, with its title (A11Y-15).
    expectAccessiblePdf(pdf.rawPayload, `Avviso di pagamento ${data.noticeCode}`);
  });

  it('gives the receipt of a paid notice only', async () => {
    expect(error(await mother.client.get(`/payment-notices/${ids.notice}/receipt`))).toEqual([
      422,
      'notice_not_paid',
    ]);
    await created(
      dsga.client.post(`/payment-notices/${ids.notice}/simulate-payment`, {
        paidAt: new Date().toISOString(),
      }),
    );
    const receipt = (
      await mother.client.get(`/payment-notices/${ids.notice}/receipt?format=json`)
    ).json();
    expect(receipt).toMatchObject({
      noticeCode: expect.any(String),
      amountCents: 5000,
      paidAt: expect.any(String),
      paymentReference: expect.any(String),
    });
    expect(receipt.creditor).toMatchObject({ taxCode: '80012345678' });
    const pdf = await mother.client.get(`/payment-notices/${ids.notice}/receipt`);
    expect(pdf.headers['content-type']).toMatch(/application\/pdf/);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expectAccessiblePdf(pdf.rawPayload, `Ricevuta di pagamento ${receipt.noticeCode}`);
    // A paid notice is not printed again to be paid: it has its receipt.
    expect(error(await mother.client.get(`/payment-notices/${ids.notice}/document`))).toEqual([
      422,
      'notice_paid',
    ]);
  });

  it('lets the DSGA and the dirigente set the creditor, checked, and the staff read it', async () => {
    expect(
      error(
        await s.secretary.post('/school/payment-settings', {
          creditorName: null,
          creditorTaxCode: '80012345678',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await dsga.client.post('/school/payment-settings', {
          creditorName: null,
          creditorTaxCode: '8001234567',
        }),
      ),
    ).toEqual([400, 'creditor_tax_code_invalid']);
    expect(
      error(
        await principal.client.post('/school/payment-settings', {
          creditorName: null,
          creditorTaxCode: '80012345678',
          cbillCode: 'AB-1',
        }),
      ),
    ).toEqual([400, 'cbill_code_invalid']);
    await created(
      principal.client.post('/school/payment-settings', {
        creditorName: null,
        creditorTaxCode: '800 1234 5678',
        cbillCode: 'ab12c',
        creditorInfo: 'Ufficio contabilità, tel. 06 0000000',
      }),
    );
    expect((await s.secretary.get('/school/payment-settings')).json()).toEqual({
      creditorName: null,
      creditorTaxCode: '80012345678',
      cbillCode: 'AB12C',
      creditorInfo: 'Ufficio contabilità, tel. 06 0000000',
    });
    // A client that leaves out the CBILL code and the contacts keeps them as they are.
    await created(
      dsga.client.post('/school/payment-settings', {
        creditorName: 'IIS di Prova',
        creditorTaxCode: '80012345678',
      }),
    );
    expect((await s.secretary.get('/school/payment-settings')).json()).toEqual({
      creditorName: 'IIS di Prova',
      creditorTaxCode: '80012345678',
      cbillCode: 'AB12C',
      creditorInfo: 'Ufficio contabilità, tel. 06 0000000',
    });
  });

  it('prints no notice that is cancelled, and none for a teacher', async () => {
    const issued = await dsga.client.post('/payment-notices', {
      recipients: { kind: 'student', studentId: ids.anna },
      purpose: 'insurance',
      description: 'Assicurazione 2026/27',
      amountCents: 1200,
      dueOn: '2099-06-30',
    });
    const id = issued.json().ids[0];
    const data = (await dsga.client.get(`/payment-notices/${id}/document?format=json`)).json();
    // Without a name of its own the school's name is printed; the CBILL code goes on the notice.
    expect(data.creditor).toMatchObject({ taxCode: '80012345678', cbillCode: 'AB12C' });
    expect(data.creditor.name).toEqual(expect.any(String));
    expect(data.qrRows).toHaveLength(33);
    expect(error(await s.teacher.client.get(`/payment-notices/${id}/document`))).toEqual([
      403,
      expect.stringMatching(/^(payments_not_visible|not_your_student)$/),
    ]);
    await created(
      dsga.client.post(`/payment-notices/${id}/cancel`, { reason: 'Emesso per errore' }),
    );
    expect(error(await mother.client.get(`/payment-notices/${id}/document`))).toEqual([
      422,
      'notice_cancelled',
    ]);
  });
});
