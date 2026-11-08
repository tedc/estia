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

/** Proposed by the subject teacher with a valid ISBN, decided by the board, listed for the class. */
describe.skipIf(!HAS_TEST_DATABASE)('textbook adoptions, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const book = (extra: Record<string, unknown> = {}) => ({
    schoolYearId: s.yearId,
    level: 4,
    section: 'B',
    subjectId: s.subjectId,
    kind: 'new_adoption',
    isbn: '978-88-08-18227-2',
    title: 'Arte nel tempo, vol. 2',
    authors: 'Autori Vari',
    publisher: 'Editore di prova',
    priceCents: 3250,
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('checks the ISBN and who proposes, then the board decides once', async () => {
    expect(
      error(
        await s.teacher.client.post('/textbook-adoptions', book({ isbn: '978-88-08-18227-3' })),
      ),
    ).toEqual([400, 'invalid_isbn']);
    expect(error(await s.otherTeacher.client.post('/textbook-adoptions', book()))).toEqual([
      403,
      'not_your_subject',
    ]);
    const id = await created(s.teacher.client.post('/textbook-adoptions', book()));
    await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ isbn: '0-306-40615-2', title: 'Atlante', required: false }),
      ),
    );
    expect(error(await s.teacher.client.post('/textbook-adoptions', book()))).toEqual([
      409,
      'already_exists',
    ]);
    const decision = {
      status: 'approved',
      decidedOn: '2027-05-15',
      reference: 'Delibera n. 12 del 15/05/2027',
    };
    expect(
      error(await s.teacher.client.post(`/textbook-adoptions/${id}/decide`, decision)),
    ).toEqual([403, 'role_required']);
    await created(principal.client.post(`/textbook-adoptions/${id}/decide`, decision));
    expect(
      error(
        await principal.client.post(`/textbook-adoptions/${id}/decide`, {
          ...decision,
          status: 'rejected',
        }),
      ),
    ).toEqual([422, 'already_decided']);
  });

  it('lists the approved books to the families of the class, with the cost', async () => {
    const list = (await s.parent.client.get(`/classes/${s.classId}/textbooks`)).json();
    expect(list.books.map((b: { isbn: string }) => b.isbn)).toEqual(['9788808182272']);
    expect(list.totalCents).toBe(3250);
    const all = (await s.teacher.client.get(`/textbook-adoptions?schoolYearId=${s.yearId}`)).json();
    expect(all.map((b: { status: string }) => b.status).sort()).toEqual(['approved', 'proposed']);
  });

  it('warns when the books of a class go over the cap of its year of course (TXB-1)', async () => {
    const caps = { capsCents: [null, null, null, 3000, null], tolerancePercent: 10 };
    expect(error(await s.teacher.client.post('/school/textbook-caps-settings', caps))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post('/school/textbook-caps-settings', caps));
    expect((await s.teacher.client.get('/school/textbook-caps-settings')).json()).toEqual({
      ...caps,
      mixedReductionPercent: 10,
      digitalReductionPercent: 30,
    });
    // Over the cap, within the 10% the board may motivate.
    const list = (await s.parent.client.get(`/classes/${s.classId}/textbooks`)).json();
    expect(list).toMatchObject({
      totalCents: 3250,
      capCents: 3000,
      overCap: true,
      overTolerance: false,
    });
    // A new required proposal: before the board decides, the year goes over the tolerance too.
    await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ isbn: '978-0-13-110362-7', title: 'Quaderno', priceCents: 900 }),
      ),
    );
    expect(
      error(await s.parent.client.get(`/textbook-adoptions/costs?schoolYearId=${s.yearId}`)),
    ).toEqual([403, 'role_required']);
    const costs = (
      await s.teacher.client.get(`/textbook-adoptions/costs?schoolYearId=${s.yearId}`)
    ).json();
    expect(costs.find((c: { classGroupId: string }) => c.classGroupId === s.classId)).toMatchObject(
      {
        classGroupId: s.classId,
        level: 4,
        section: 'B',
        totalCents: 4150,
        capCents: 3000,
        baseCapCents: 3000,
        reductionPercent: 0,
        excessCents: 1150,
        overCap: true,
        overTolerance: true,
        verdict: 'over_tolerance',
        motivationReference: null,
        unpricedBooks: 0,
      },
    );
  });

  // TEST-1: who must be refused.
  it('lets only who proposed a book withdraw the proposal', async () => {
    const id = await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ isbn: '9788808000002', title: 'Eserciziario', priceCents: 1200 }),
      ),
    );
    expect(
      error(
        await s.otherTeacher.client.post(`/textbook-adoptions/${id}/withdraw`, {
          reason: 'Non serve',
        }),
      ),
    ).toEqual([403, 'not_your_proposal']);
  });
});

/** The format of the books lowers the cap; the motivated deliberation covers the excess (TXT-1). */
describe.skipIf(!HAS_TEST_DATABASE)('textbook formats and the motivated deliberation', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const book = (isbn: string, format: string, priceCents: number) => ({
    schoolYearId: s.yearId,
    level: 4,
    section: 'B',
    subjectId: s.subjectId,
    kind: 'new_adoption',
    format,
    isbn,
    title: `Libro ${isbn}`,
    authors: 'Autori Vari',
    publisher: 'Editore di prova',
    priceCents,
  });
  const ofClass = async () =>
    (
      (await s.teacher.client.get(`/textbook-adoptions/costs?schoolYearId=${s.yearId}`)).json() as {
        classGroupId: string;
      }[]
    ).find((c) => c.classGroupId === s.classId);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    await created(
      principal.client.post('/school/textbook-caps-settings', {
        capsCents: [null, null, null, 10_000, null],
        tolerancePercent: 10,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lowers the cap of the class when every required book is digital or mixed', async () => {
    expect(
      error(await s.teacher.client.post('/textbook-adoptions', book('9788808182272', 'paper', 1))),
    ).toEqual([400, 'validation_failed']);
    await created(
      s.teacher.client.post('/textbook-adoptions', book('9788808182272', 'digital', 3000)),
    );
    await created(
      s.teacher.client.post('/textbook-adoptions', book('9780306406157', 'digital', 3500)),
    );
    expect(await ofClass()).toMatchObject({
      totalCents: 6500,
      baseCapCents: 10_000,
      reductionPercent: 30,
      capCents: 7000,
      verdict: 'within',
    });
    await created(
      s.teacher.client.post('/textbook-adoptions', book('9780131103627', 'mixed', 1000)),
    );
    expect(await ofClass()).toMatchObject({ reductionPercent: 10, capCents: 9000 });
    const list = (
      await s.teacher.client.get(`/textbook-adoptions?schoolYearId=${s.yearId}`)
    ).json();
    expect(list.map((b: { format: string }) => b.format).sort()).toEqual([
      'digital',
      'digital',
      'mixed',
    ]);
  });

  it('says the excess needs the motivated deliberation, then that it is covered', async () => {
    await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book('9788808000002', 'print_with_digital', 3000),
      ),
    );
    expect(await ofClass()).toMatchObject({
      totalCents: 10_500,
      capCents: 10_000,
      excessCents: 500,
      verdict: 'needs_motivation',
    });
    const motivation = {
      schoolYearId: s.yearId,
      level: 4,
      motivation: 'Nuovo atlante di laboratorio per tutte le quarte.',
      reference: 'Delibera n. 4 del 15/05/2027',
    };
    expect(error(await s.teacher.client.post('/textbook-cap-motivations', motivation))).toEqual([
      403,
      'role_required',
    ]);
    const id = await created(principal.client.post('/textbook-cap-motivations', motivation));
    expect(error(await principal.client.post('/textbook-cap-motivations', motivation))).toEqual([
      409,
      'already_exists',
    ]);
    expect(await ofClass()).toMatchObject({
      verdict: 'covered',
      motivationId: id,
      motivationReference: 'Delibera n. 4 del 15/05/2027',
    });
    const csv = await s.teacher.client.get(
      `/textbook-adoptions/costs.csv?schoolYearId=${s.yearId}`,
    );
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body).toContain('Coperto dalla delibera motivata');
    expect(
      error(await s.parent.client.get(`/textbook-adoptions/costs.csv?schoolYearId=${s.yearId}`)),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post(`/textbook-cap-motivations/${id}/cancel`, {
        reason: 'Delibera errata',
      }),
    );
    expect(await ofClass()).toMatchObject({ verdict: 'needs_motivation', motivationId: null });
    const all = (
      await s.teacher.client.get(`/textbook-cap-motivations?schoolYearId=${s.yearId}`)
    ).json();
    expect(all).toHaveLength(1);
    expect(all[0].cancellation.reason).toBe('Delibera errata');
  });
});
