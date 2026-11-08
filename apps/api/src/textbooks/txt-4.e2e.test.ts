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
 * TXT-4: the adopted books by class on the school's public page, without signing in, and the CSV
 * of the adoptions for booksellers and publishers, both as the school chose.
 */
describe.skipIf(!HAS_TEST_DATABASE)('textbooks published and exported, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let code: string;
  const publicGet = (query = '') =>
    h.app.inject({ method: 'GET', url: `/public/schools/${code}/textbooks${query}` });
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
  const decision = {
    status: 'approved',
    decidedOn: '2027-05-15',
    reference: 'Delibera n. 12 del 15/05/2027',
  };

  beforeAll(async () => {
    h = await startHarness({ env: { PUBLIC_RATE_LIMIT: '1000' } });
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    code = `TEST${s.schoolId.slice(-8)}`;
    const approved = await created(s.teacher.client.post('/textbook-adoptions', book()));
    await created(principal.client.post(`/textbook-adoptions/${approved}/decide`, decision));
    const recommended = await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ isbn: '0-306-40615-2', title: 'Atlante', required: false, priceCents: 1500 }),
      ),
    );
    await created(principal.client.post(`/textbook-adoptions/${recommended}/decide`, decision));
    // Still a proposal: never public, never exported.
    await created(
      s.teacher.client.post(
        '/textbook-adoptions',
        book({ isbn: '978-0-13-110362-7', title: 'Quaderno in bozza' }),
      ),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('publishes the approved books by class to everyone, without people', async () => {
    const response = await publicGet();
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body).toMatchObject({
      school: { ministryCode: code },
      published: true,
      showPrices: true,
      schoolYearId: s.yearId,
    });
    expect(body.years.map((y: { id: string }) => y.id)).toEqual([s.yearId]);
    expect(body.classes).toHaveLength(1);
    expect(body.classes[0]).toMatchObject({ level: 4, section: 'B', totalCents: 3250 });
    expect(body.classes[0].books.map((b: { title: string }) => b.title).sort()).toEqual([
      'Arte nel tempo, vol. 2',
      'Atlante',
    ]);
    // The fields of the book only: no ids, no proposer, no decision.
    expect(JSON.stringify(body)).not.toMatch(/proposedBy|decidedBy|Delibera n\. 12/);
    expect(
      error(await h.app.inject({ method: 'GET', url: '/public/schools/XX/textbooks' })),
    ).toEqual([400, 'validation_failed']);
  });

  it('exports the adoptions as CSV for the staff, with the school code', async () => {
    expect(
      error(await s.parent.client.get(`/textbook-adoptions/export?schoolYearId=${s.yearId}`)),
    ).toEqual([403, 'role_required']);
    const response = await s.teacher.client.get(
      `/textbook-adoptions/export?schoolYearId=${s.yearId}`,
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/csv/);
    expect(response.headers['content-disposition']).toMatch(/adozioni-.*\.csv/);
    const lines = response.body.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toMatch(/^Codice scuola;Anno di corso;Sezione/);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain(`${code};4;B;`);
    expect(response.body).not.toContain('Quaderno in bozza');
  });

  it('follows the school’s choices, changed only by the presidenza', async () => {
    const settings = {
      published: true,
      showPrices: false,
      showRecommended: false,
      exportSeparator: 'tab',
    };
    expect((await s.teacher.client.get('/school/textbook-publication-settings')).json()).toEqual({
      published: true,
      showPrices: true,
      showRecommended: true,
      exportSeparator: 'semicolon',
    });
    expect(
      error(await s.teacher.client.post('/school/textbook-publication-settings', settings)),
    ).toEqual([403, 'role_required']);
    await created(principal.client.post('/school/textbook-publication-settings', settings));
    const body = (await publicGet()).json();
    expect(body.showPrices).toBe(false);
    expect(body.classes[0].totalCents).toBeNull();
    expect(body.classes[0].books).toEqual([
      expect.objectContaining({ title: 'Arte nel tempo, vol. 2', priceCents: null }),
    ]);
    const csv = (await s.teacher.client.get(`/textbook-adoptions/export?schoolYearId=${s.yearId}`))
      .body;
    expect(csv).toContain('Codice scuola\tAnno di corso');
    await created(
      principal.client.post('/school/textbook-publication-settings', {
        ...settings,
        published: false,
      }),
    );
    expect((await publicGet()).json()).toMatchObject({ published: false, years: [], classes: [] });
  });
});
