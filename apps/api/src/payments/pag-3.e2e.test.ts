import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

// TASK PAG-3: togli lo skip e fallo passare.
// The printable notice (avviso pagoPA, «Avviso di pagamento» of the PagoPA specifications) as a PDF
// with the data of the creditor (name and codice fiscale of the school, a setting of the presidenza),
// the debtor, the codice avviso, amount, due date and the QR code
// `PAGOPA|002|<codice avviso>|<CF ente>|<importo in centesimi>`; and the receipt of a paid notice.
// `?format=json` gives the same data, so tests and the web app read them without parsing a PDF.
describe.skip('printable notice and receipt (PAG-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: { userId: string; client: Client };
  let mother: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    mother = await addMember(s, 'guardian', 'Mamma Bianchi');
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
  });
});
