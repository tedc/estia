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
import { todayInItaly } from '../common/access';

/**
 * PROT-7: the segnatura di protocollo of a registration, with the school's codice IPA, AOO and
 * register (DPR 445/2000, art. 55; Linee guida AgID 2021, allegato 6). The codes are the
 * school's: none until it writes them, and then no segnatura is invented.
 */
describe.skipIf(!HAS_TEST_DATABASE)('segnatura di protocollo (PROT-7)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let classId: string;
  const ids: Record<string, string> = {};
  const today = todayInItaly();
  const [y, m, d] = today.split('-');
  const register = (extra: Record<string, unknown> = {}) =>
    s.secretary.post('/protocol/entries', {
      direction: 'incoming',
      correspondent: 'Ufficio scolastico regionale',
      subject: 'Nota sugli organici <ATA> & docenti',
      classId,
      ...extra,
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    dsga = await addMember(s, 'dsga', 'Dsga');
    await principal.client.post('/protocol/classes/defaults');
    const classes = (await s.secretary.get('/protocol/classes')).json();
    classId = classes.find((c: { code: string }) => c.code === 'VII.1').id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gives no segnatura while the school has not written its codes', async () => {
    expect((await s.secretary.get('/school/protocol-segnatura-settings')).json()).toEqual({
      ipaCode: null,
      aooCode: null,
      registerCode: null,
    });
    const entry = (await register()).json();
    ids.before = entry.id;
    expect(entry).toMatchObject({ segnatura: null, segnaturaXml: null });
    expect(error(await s.secretary.get(`/protocol/entries/${entry.id}/segnatura.xml`))).toEqual([
      422,
      'segnatura_codes_missing',
    ]);
  });

  it('takes the codes from who answers for the protocol, as codes only', async () => {
    const codes = { ipaCode: 'ISTSC_FIIS01200X', aooCode: 'aoo_fiis01200x', registerCode: 'reg' };
    expect(error(await s.secretary.post('/school/protocol-segnatura-settings', codes))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await principal.client.post('/school/protocol-segnatura-settings', {
          ...codes,
          aooCode: 'AOO 1',
        }),
      ),
    ).toEqual([422, 'invalid_aoo_code']);
    await created(dsga.client.post('/school/protocol-segnatura-settings', codes));
    expect((await s.secretary.get('/school/protocol-segnatura-settings')).json()).toEqual({
      ipaCode: 'istsc_fiis01200x',
      aooCode: 'AOO_FIIS01200X',
      registerCode: 'REG',
    });
  });

  it('returns the segnatura of a registration: the stamp and the Segnatura.xml', async () => {
    const response = await register({ documentSha256: 'ab'.repeat(32) });
    expect(response.statusCode).toBe(201);
    const entry = response.json();
    ids.after = entry.id;
    const number = String(entry.number).padStart(7, '0');
    expect(entry.segnatura).toBe(
      `istsc_fiis01200x - AOO_FIIS01200X - REG - ${number} - ${d}/${m}/${y} - E`,
    );
    expect(entry.segnaturaXml).toContain(
      '<CodiceAmministrazione>istsc_fiis01200x</CodiceAmministrazione>',
    );
    expect(entry.segnaturaXml).toContain('<CodiceAOO>AOO_FIIS01200X</CodiceAOO>');
    expect(entry.segnaturaXml).toContain(`<NumeroRegistrazione>${number}</NumeroRegistrazione>`);
    expect(entry.segnaturaXml).toContain('<Classifica>VII.1</Classifica>');
    expect(entry.segnaturaXml).toContain('&lt;ATA&gt; &amp; docenti');

    // The detail has both, the list only the stamp, the file is the same XML.
    const detail = (await s.secretary.get(`/protocol/entries/${entry.id}`)).json();
    expect(detail).toMatchObject({ segnatura: entry.segnatura, segnaturaXml: entry.segnaturaXml });
    const list = (await s.secretary.get(`/protocol/entries?year=${y}`)).json();
    const listed = list.find((e: { id: string }) => e.id === entry.id);
    expect(listed.segnatura).toBe(entry.segnatura);
    expect(listed).not.toHaveProperty('segnaturaXml');
    const file = await s.secretary.get(`/protocol/entries/${entry.id}/segnatura.xml`);
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toContain('application/xml');
    expect(file.body).toBe(entry.segnaturaXml);
  });

  it('shows the stamp of a reserved entry to every reader, its XML only to who may read it', async () => {
    const office = await addMember(s, 'admin_assistant_staff', 'Ufficio personale');
    const entry = (await register({ reserved: true, subject: 'Procedimento disciplinare' })).json();
    const list = (await office.client.get(`/protocol/entries?year=${y}`)).json();
    expect(list.find((e: { id: string }) => e.id === entry.id).segnatura).toBe(entry.segnatura);
    expect(error(await office.client.get(`/protocol/entries/${entry.id}/segnatura.xml`))).toEqual([
      403,
      'reserved_entry',
    ]);
    const file = await principal.client.get(`/protocol/entries/${entry.id}/segnatura.xml`);
    expect(file.body).toContain('<Oggetto>Procedimento disciplinare</Oggetto>');
  });

  it('keeps on each entry the codes it was registered with when the school changes them', async () => {
    const after = (await s.secretary.get(`/protocol/entries/${ids.after}`)).json();
    await created(
      principal.client.post('/school/protocol-segnatura-settings', {
        ipaCode: 'istsc_fiis01200x',
        aooCode: 'AOO_FIIS01200X',
        registerCode: 'REG_NUOVO',
      }),
    );
    const again = (await s.secretary.get(`/protocol/entries/${ids.after}`)).json();
    expect(again.segnatura).toBe(after.segnatura);
    expect(again.segnaturaXml).toBe(after.segnaturaXml);
    expect((await s.secretary.get(`/protocol/entries/${ids.before}`)).json().segnatura).toBeNull();
    const next = (await register()).json();
    expect(next.segnatura).toContain(' - REG_NUOVO - ');
  });
});
