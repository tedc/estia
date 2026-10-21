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

// TASK PROT-2: togli lo skip e fallo passare.
// The segnatura of a protocol entry (Linee guida AgID sul documento informatico, 2021, allegato 6):
// the XML with the codes of the administration (IPA) and of its AOO, number, date, subject and
// classification. The codes are a setting of the school; the source goes in docs/decisions.md.
describe.skip('protocol segnatura (PROT-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let entry: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    await principal.client.post('/protocol/classes/defaults');
    const classes = (await s.secretary.get('/protocol/classes')).json();
    entry = await created(
      s.secretary.post('/protocol/entries', {
        direction: 'outgoing',
        correspondent: 'Comune di Esempio',
        subject: 'Richiesta di manutenzione della palestra',
        classId: classes.find((c: { code: string }) => c.code === 'VI.9')?.id ?? classes[0].id,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('wants the IPA and AOO codes, set by the presidenza', async () => {
    expect(error(await s.secretary.get(`/protocol/entries/${entry}/segnatura`))).toEqual([
      422,
      'protocol_codes_missing',
    ]);
    const codes = { ipaCode: 'istsc_test01', aooCode: 'AOO_TEST01' };
    expect(error(await s.teacher.client.post('/school/protocol-settings', codes))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(await principal.client.post('/school/protocol-settings', { ...codes, ipaCode: 'x' })),
    ).toEqual([400, 'validation_failed']);
    await created(principal.client.post('/school/protocol-settings', codes));
  });

  it('gives the XML segnatura of an entry, to who may read the register only', async () => {
    expect(error(await s.teacher.client.get(`/protocol/entries/${entry}/segnatura`))).toEqual([
      403,
      'protocol_access_required',
    ]);
    const response = await s.secretary.get(`/protocol/entries/${entry}/segnatura`);
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/xml/);
    const xml = response.body;
    expect(xml).toContain('<CodiceAmministrazione>istsc_test01</CodiceAmministrazione>');
    expect(xml).toContain('<CodiceAOO>AOO_TEST01</CodiceAOO>');
    expect(xml).toMatch(/<NumeroRegistrazione>0000001<\/NumeroRegistrazione>/);
    expect(xml).toMatch(/<DataRegistrazione>\d{4}-\d{2}-\d{2}<\/DataRegistrazione>/);
    expect(xml).toContain('<Oggetto>Richiesta di manutenzione della palestra</Oggetto>');
    // Text is escaped: an ampersand in a subject never breaks the XML.
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
  });
});
