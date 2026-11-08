import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

/**
 * TXT-3: the school lends its books (comodato d'uso). Copies with inventory number and state,
 * requests ranked by the school's criteria, deliveries and returns, contributions per student;
 * the family sees what it has on loan and when it goes back.
 */
describe.skipIf(!HAS_TEST_DATABASE)("books on loan (comodato d'uso), end to end", () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let otherStudentId: string;
  let mine: string;
  let paper: string;
  let returnedLoanId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    otherStudentId = await created(
      s.secretary.post('/students', {
        givenName: 'Marco',
        familyName: 'Neri',
        birthDate: '2009-01-20',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: otherStudentId,
        classGroupId: s.otherClassId,
        startsOn: '2026-09-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the presidenza choose how the school lends its books', async () => {
    expect((await s.teacher.client.get('/school/textbook-loan-settings')).json()).toEqual({
      criteria: ['isee', 'submitted_at'],
      iseeMaxCents: null,
      missingIsee: 'exclude',
      returnBy: '06-30',
    });
    const settings = {
      criteria: ['isee', 'submitted_at'],
      iseeMaxCents: 2_000_000,
      missingIsee: 'exclude',
      returnBy: '06-30',
    };
    expect(error(await s.teacher.client.post('/school/textbook-loan-settings', settings))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await principal.client.post('/school/textbook-loan-settings', {
          ...settings,
          returnBy: '02-29',
        }),
      ),
    ).toEqual([400, 'invalid_return_day']);
    expect(
      error(
        await principal.client.post('/school/textbook-loan-settings', {
          ...settings,
          criteria: ['isee', 'isee'],
        }),
      ),
    ).toEqual([400, 'validation_failed']);
    await created(principal.client.post('/school/textbook-loan-settings', settings));
  });

  it('ranks the requests of the families by the criteria of the school', async () => {
    expect(
      error(
        await s.teacher.client.post('/textbook-loan-requests', {
          studentId: s.studentId,
          schoolYearId: s.yearId,
        }),
      ),
    ).toEqual([403, 'role_required']);
    // The family does not list the years: the request goes to the latest one.
    mine = await created(
      s.parent.client.post('/textbook-loan-requests', {
        studentId: s.studentId,
        iseeCents: 1_500_000,
        dependentChildren: 2,
      }),
    );
    expect(
      error(
        await s.parent.client.post('/textbook-loan-requests', {
          studentId: s.studentId,
          schoolYearId: s.yearId,
        }),
      ),
    ).toEqual([409, 'already_exists']);
    expect(
      error(
        await s.parent.client.post('/textbook-loan-requests', {
          studentId: otherStudentId,
          schoolYearId: s.yearId,
        }),
      ),
    ).toEqual([403, 'not_your_student']);
    // The office records a request on paper, with a lower ISEE.
    paper = await created(
      s.secretary.post('/textbook-loan-requests', {
        studentId: otherStudentId,
        schoolYearId: s.yearId,
        iseeCents: 900_000,
      }),
    );
    expect(
      error(await s.parent.client.get(`/textbook-loan-requests?schoolYearId=${s.yearId}`)),
    ).toEqual([403, 'role_required']);
    const ranked = (
      await s.secretary.get(`/textbook-loan-requests?schoolYearId=${s.yearId}`)
    ).json();
    expect(ranked.map((r: { id: string; position: number }) => [r.id, r.position])).toEqual([
      [paper, 1],
      [mine, 2],
    ]);
    expect(ranked[1]).toMatchObject({ level: 4, admitted: true, status: 'submitted' });
    // The school changes its criteria: more children first.
    await created(
      principal.client.post('/school/textbook-loan-settings', {
        criteria: ['dependent_children', 'isee'],
        iseeMaxCents: null,
        missingIsee: 'exclude',
        returnBy: '06-30',
      }),
    );
    const again = (
      await s.secretary.get(`/textbook-loan-requests?schoolYearId=${s.yearId}`)
    ).json();
    expect(again.map((r: { id: string }) => r.id)).toEqual([mine, paper]);
    expect(
      error(
        await s.secretary.post(`/textbook-loan-requests/${mine}/decide`, { status: 'refused' }),
      ),
    ).toEqual([400, 'note_required']);
    await created(
      s.secretary.post(`/textbook-loan-requests/${mine}/decide`, { status: 'granted' }),
    );
    expect(
      error(
        await s.secretary.post(`/textbook-loan-requests/${mine}/decide`, { status: 'granted' }),
      ),
    ).toEqual([422, 'already_decided']);
  });

  it('applies the ISEE threshold of the school, with a request without ISEE as it chose', async () => {
    // A student of age asks for herself, without declaring the ISEE.
    const adultId = await created(
      s.secretary.post('/students', {
        givenName: 'Sara',
        familyName: 'Galli',
        birthDate: '2007-05-02',
      }),
    );
    const account = await addMember(s, 'student', 'Sara Galli');
    await created(s.secretary.post(`/students/${adultId}/account`, { email: account.email }));
    const adult = await created(
      account.client.post('/textbook-loan-requests', {
        studentId: adultId,
        schoolYearId: s.yearId,
      }),
    );
    const threshold = {
      criteria: ['isee', 'submitted_at'],
      iseeMaxCents: 1_000_000,
      missingIsee: 'exclude',
      returnBy: '06-30',
    };
    await created(principal.client.post('/school/textbook-loan-settings', threshold));
    type Row = {
      id: string;
      position: number | null;
      admitted: boolean;
      notAdmittedReason: string;
    };
    const view = async () =>
      (
        (await s.secretary.get(`/textbook-loan-requests?schoolYearId=${s.yearId}`)).json() as Row[]
      ).map((r) => [r.id, r.position, r.admitted, r.notAdmittedReason]);
    expect(await view()).toEqual(
      expect.arrayContaining([
        [paper, 1, true, null],
        [mine, null, false, 'over_isee'],
        [adult, null, false, 'isee_missing'],
      ]),
    );
    await created(
      principal.client.post('/school/textbook-loan-settings', {
        ...threshold,
        missingIsee: 'last',
      }),
    );
    expect(await view()).toEqual(
      expect.arrayContaining([
        [paper, 1, true, null],
        [adult, 2, true, null],
        [mine, null, false, 'over_isee'],
      ]),
    );
    await created(
      principal.client.post('/school/textbook-loan-settings', {
        ...threshold,
        iseeMaxCents: null,
      }),
    );
  });

  it('keeps the household ISEE away from a minor student', async () => {
    const account = await addMember(s, 'student', 'Giulia Verdi');
    await created(s.secretary.post(`/students/${s.studentId}/account`, { email: account.email }));
    expect(
      error(
        await account.client.post('/textbook-loan-requests', {
          studentId: s.studentId,
          schoolYearId: s.yearId,
          iseeCents: 100_000,
        }),
      ),
    ).toEqual([403, 'request_not_allowed']);
    const own = (await account.client.get(`/students/${s.studentId}/textbook-loans`)).json();
    expect(own.requests).toEqual([
      expect.objectContaining({ id: mine, iseeCents: null, dependentChildren: null }),
    ]);
    const family = (await s.parent.client.get(`/students/${s.studentId}/textbook-loans`)).json();
    expect(family.requests).toEqual([
      expect.objectContaining({ id: mine, iseeCents: 1_500_000, dependentChildren: 2 }),
    ]);
  });

  it('lends a copy, takes it back with its state, and shows the family what it has', async () => {
    expect(
      error(
        await s.teacher.client.post('/textbook-copies', {
          isbn: '978-88-08-18227-2',
          title: 'Arte nel tempo, vol. 2',
          inventoryNumber: 'LIB-001',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await s.secretary.post('/textbook-copies', {
          isbn: '978-88-08-18227-3',
          title: 'Arte nel tempo, vol. 2',
          inventoryNumber: 'LIB-001',
        }),
      ),
    ).toEqual([400, 'invalid_isbn']);
    const copyId = await created(
      s.secretary.post('/textbook-copies', {
        isbn: '978-88-08-18227-2',
        title: 'Arte nel tempo, vol. 2',
        inventoryNumber: 'LIB-001',
      }),
    );
    expect(
      error(
        await s.secretary.post('/textbook-copies', {
          isbn: '978-88-08-18227-2',
          title: 'Arte nel tempo, vol. 2',
          inventoryNumber: 'LIB-001',
        }),
      ),
    ).toEqual([409, 'already_exists']);
    const loanId = await created(
      s.secretary.post('/textbook-loans', {
        copyId,
        studentId: s.studentId,
        schoolYearId: s.yearId,
        deliveredOn: '2026-09-20',
      }),
    );
    returnedLoanId = loanId;
    expect(
      error(
        await s.secretary.post('/textbook-loans', {
          copyId,
          studentId: otherStudentId,
          schoolYearId: s.yearId,
          deliveredOn: '2026-09-21',
        }),
      ),
    ).toEqual([422, 'copy_on_loan']);
    const family = (await s.parent.client.get(`/students/${s.studentId}/textbook-loans`)).json();
    expect(family.loans).toEqual([
      expect.objectContaining({
        id: loanId,
        inventoryNumber: 'LIB-001',
        conditionOut: 'good',
        // The day of the school: the first 30th of June after the delivery.
        dueOn: '2027-06-30',
        returnedOn: null,
      }),
    ]);
    expect(family.requests).toHaveLength(1);
    expect(error(await s.teacher.client.get(`/students/${s.studentId}/textbook-loans`))).toEqual([
      403,
      'not_your_student',
    ]);
    expect(
      error(
        await s.secretary.post(`/textbook-loans/${loanId}/return`, {
          returnedOn: '2026-09-01',
          condition: 'worn',
        }),
      ),
    ).toEqual([422, 'return_before_delivery']);
    await created(
      s.secretary.post(`/textbook-loans/${loanId}/return`, {
        returnedOn: '2027-06-10',
        condition: 'damaged',
        notes: 'Copertina strappata',
      }),
    );
    const copies = (await s.secretary.get('/textbook-copies')).json();
    expect(copies.find((c: { id: string }) => c.id === copyId)).toMatchObject({
      condition: 'damaged',
      loanId: null,
    });
    // A damaged copy is not lent again.
    expect(
      error(
        await s.secretary.post('/textbook-loans', {
          copyId,
          studentId: otherStudentId,
          schoolYearId: s.yearId,
          deliveredOn: '2027-06-11',
        }),
      ),
    ).toEqual([422, 'copy_not_lendable']);
  });

  it('lends only on a granted request of the same year, and annuls with a reason', async () => {
    const copyId = await created(
      s.secretary.post('/textbook-copies', {
        isbn: '978-88-08-18227-2',
        title: 'Arte nel tempo, vol. 2',
        inventoryNumber: 'LIB-002',
      }),
    );
    const delivery = { copyId, schoolYearId: s.yearId, deliveredOn: '2026-09-22' };
    // The paper request is still to be decided.
    expect(
      error(
        await s.secretary.post('/textbook-loans', {
          ...delivery,
          studentId: otherStudentId,
          requestId: paper,
        }),
      ),
    ).toEqual([422, 'request_not_granted']);
    const nextYear = await created(
      s.secretary.post('/school-years', {
        label: '2027/28',
        startsOn: '2027-09-01',
        endsOn: '2028-08-31',
      }),
    );
    expect(
      error(
        await s.secretary.post('/textbook-loans', {
          ...delivery,
          schoolYearId: nextYear,
          studentId: s.studentId,
          requestId: mine,
        }),
      ),
    ).toEqual([422, 'request_mismatch']);
    const loanId = await created(
      s.secretary.post('/textbook-loans', { ...delivery, studentId: s.studentId, requestId: mine }),
    );

    // Withdrawn by who submitted it or by the office, only before the decision.
    expect(
      error(
        await s.parent.client.post(`/textbook-loan-requests/${paper}/withdraw`, {
          reason: 'Non serve più',
        }),
      ),
    ).toEqual([403, 'not_your_request']);
    expect(
      error(
        await s.parent.client.post(`/textbook-loan-requests/${mine}/withdraw`, {
          reason: 'Non serve più',
        }),
      ),
    ).toEqual([422, 'already_decided']);
    await created(
      s.secretary.post(`/textbook-loan-requests/${paper}/withdraw`, { reason: 'Ritirata a voce' }),
    );
    expect(
      error(
        await s.secretary.post(`/textbook-loan-requests/${paper}/withdraw`, { reason: 'Ancora' }),
      ),
    ).toEqual([422, 'request_withdrawn']);

    // A copy on loan does not leave the stock; a loan comes back or is annulled, once.
    expect(
      error(await s.secretary.post(`/textbook-copies/${copyId}/retire`, { reason: 'Usurata' })),
    ).toEqual([422, 'copy_on_loan']);
    expect(
      error(
        await s.secretary.post(`/textbook-loans/${returnedLoanId}/cancel`, { reason: 'Errore' }),
      ),
    ).toEqual([422, 'already_returned']);
    await created(
      s.secretary.post(`/textbook-loans/${loanId}/cancel`, {
        reason: 'Consegna registrata due volte',
      }),
    );
    expect(
      error(await s.secretary.post(`/textbook-loans/${loanId}/cancel`, { reason: 'Ancora' })),
    ).toEqual([422, 'loan_cancelled']);
    await created(s.secretary.post(`/textbook-copies/${copyId}/retire`, { reason: 'Usurata' }));
    expect(
      error(await s.secretary.post(`/textbook-copies/${copyId}/retire`, { reason: 'Ancora' })),
    ).toEqual([422, 'copy_retired']);
  });

  it('records the contributions and vouchers of a student, annulled with a reason', async () => {
    const aid = {
      studentId: s.studentId,
      schoolYearId: s.yearId,
      kind: 'voucher',
      amountCents: 15_000,
      source: 'Comune, buono libri 2026/27',
      receivedOn: '2026-10-01',
    };
    expect(error(await s.parent.client.post('/textbook-aids', aid))).toEqual([
      403,
      'role_required',
    ]);
    const id = await created(s.secretary.post('/textbook-aids', aid));
    expect(
      (await s.parent.client.get(`/students/${s.studentId}/textbook-loans`)).json().aids,
    ).toEqual([expect.objectContaining({ id, kind: 'voucher', amountCents: 15_000 })]);
    await created(
      s.secretary.post(`/textbook-aids/${id}/cancel`, { reason: 'Registrato due volte' }),
    );
    expect(
      error(await s.secretary.post(`/textbook-aids/${id}/cancel`, { reason: 'Ancora' })),
    ).toEqual([422, 'aid_cancelled']);
    expect(
      (await s.parent.client.get(`/students/${s.studentId}/textbook-loans`)).json().aids,
    ).toEqual([]);
  });
});
