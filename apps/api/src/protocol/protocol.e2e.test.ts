import { createHash } from 'node:crypto';
import { DEFAULT_TITOLARIO } from '@registro/domain';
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

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
const OTHER_PDF = Buffer.from('%PDF-1.7\n2 0 obj << >> endobj\ntrailer\n%%EOF\n');
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

/** The protocol register: titolario, gapless numbers, fingerprints, annulment, daily register. */
describe.skipIf(!HAS_TEST_DATABASE)('protocol, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const today = todayInItaly();
  const year = Number(today.slice(0, 4));
  const incoming = (extra: Record<string, unknown> = {}) =>
    s.secretary.post('/protocol/entries', {
      direction: 'incoming',
      correspondent: 'Ufficio scolastico regionale',
      subject: 'Nota sugli organici del personale',
      classId: ids.class,
      senderReference: 'AOODRLA 1234',
      senderDate: today,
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

  it('loads the default titolario once, kept by the principal, not by the office', async () => {
    expect(error(await s.secretary.post('/protocol/classes/defaults'))).toEqual([
      403,
      'protocol_cancel_required',
    ]);
    const first = await principal.client.post('/protocol/classes/defaults');
    expect(first.json()).toEqual({ added: DEFAULT_TITOLARIO.length });
    expect((await principal.client.post('/protocol/classes/defaults')).json()).toEqual({
      added: 0,
    });
    expect(
      error(await principal.client.post('/protocol/classes', { code: 'IX.1', title: 'Altro' })),
    ).toEqual([422, 'parent_class_missing']);
    ids.extra = await created(
      principal.client.post('/protocol/classes', { code: 'VII.4.1', title: 'Malattia' }),
    );
    const classes = (await s.secretary.get('/protocol/classes')).json();
    ids.class = classes.find((c: { code: string }) => c.code === 'VII.1').id;
    expect(classes.find((c: { id: string }) => c.id === ids.extra).parentId).toBe(
      classes.find((c: { code: string }) => c.code === 'VII.4').id,
    );
    expect(error(await s.teacher.client.get('/protocol/classes'))).toEqual([
      403,
      'protocol_access_required',
    ]);
  });

  it('numbers 1, 2, 3 without holes even when registering at the same time', async () => {
    const valid = {
      direction: 'internal',
      correspondent: 'Ufficio',
      subject: 'Nota',
      classId: ids.class,
    };
    expect(error(await s.teacher.client.post('/protocol/entries', valid))).toEqual([
      403,
      'protocol_register_required',
    ]);
    const responses = await Promise.all([incoming(), incoming(), incoming()]);
    expect(responses.map((r) => r.statusCode)).toEqual([201, 201, 201]);
    const numbers = responses.map((r) => r.json().number).sort();
    expect(numbers).toEqual([1, 2, 3]);
    const third = responses.find((r) => r.json().number === 3)?.json();
    expect(third).toMatchObject({ year, signature: `0000003/${year}`, documentSha256: null });
    ids.first = responses.find((r) => r.json().number === 1)?.json().id;

    const list = (await s.secretary.get(`/protocol/entries?year=${year}`)).json();
    expect(list.map((e: { number: number }) => e.number)).toEqual([1, 2, 3]);
    expect(list[0]).toMatchObject({ classificationCode: 'VII.1', registeredByName: 'Segreteria' });
  });

  it('refuses a sender protocol on an outgoing document and a retired class', async () => {
    expect(error(await incoming({ direction: 'outgoing' }))).toEqual([400, 'validation_failed']);
    await created(
      principal.client.post(`/protocol/classes/${ids.extra}/retire`, { reason: 'Non serve' }),
    );
    expect(error(await incoming({ classId: ids.extra }))).toEqual([422, 'unknown_protocol_class']);
  });

  it('fixes the fingerprint at registration: only that file is attached, and kept', async () => {
    const response = await incoming({ documentSha256: sha256(PDF) });
    expect(response.json()).toMatchObject({ number: 4, documentSha256: sha256(PDF) });
    ids.withDocument = response.json().id;
    const query = `ownerKind=protocol_entry&ownerId=${ids.withDocument}&filename=nota.pdf`;
    expect(error(await s.secretary.postBytes(`/attachments?${query}`, OTHER_PDF))).toEqual([
      422,
      'not_the_registered_document',
    ]);
    expect(error(await s.teacher.client.postBytes(`/attachments?${query}`, PDF))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    const upload = await s.secretary.postBytes(`/attachments?${query}`, PDF);
    expect(upload.statusCode).toBe(201);
    expect(upload.json().sha256).toBe(sha256(PDF));
    ids.attachment = upload.json().id;
    expect(
      error(
        await s.secretary.post(`/attachments/${ids.attachment}/withdraw`, { reason: 'Errore' }),
      ),
    ).toEqual([422, 'registered_document_kept']);
    expect((await principal.client.get(`/attachments/${ids.attachment}/content`)).statusCode).toBe(
      200,
    );

    // An outgoing reply registered with a document already in the register takes its fingerprint.
    const reply = await s.secretary.post('/protocol/entries', {
      direction: 'outgoing',
      correspondent: 'Ufficio scolastico regionale',
      subject: 'Risposta alla nota sugli organici',
      classId: ids.class,
      documentAttachmentId: ids.attachment,
    });
    expect(reply.json()).toMatchObject({ number: 5, documentSha256: sha256(PDF) });
  });

  it('is annulled only by who answers for the protocol, once; the number stays taken', async () => {
    const body = { reason: 'Registrato due volte', authorization: 'Autorizzazione del DS prot. 6' };
    expect(error(await s.secretary.post(`/protocol/entries/${ids.first}/cancel`, body))).toEqual([
      403,
      'protocol_cancel_required',
    ]);
    expect(
      error(
        await principal.client.post(`/protocol/entries/${ids.first}/cancel`, { reason: 'Doppio' }),
      ),
    ).toEqual([400, 'validation_failed']);
    await created(principal.client.post(`/protocol/entries/${ids.first}/cancel`, body));
    expect(
      error(await principal.client.post(`/protocol/entries/${ids.first}/cancel`, body)),
    ).toEqual([422, 'already_cancelled']);
    const entry = (await s.secretary.get(`/protocol/entries/${ids.first}`)).json();
    expect(entry).toMatchObject({
      number: 1,
      cancellation: { reason: 'Registrato due volte' },
      cancellationAuthorization: 'Autorizzazione del DS prot. 6',
    });
    expect((await incoming()).json().number).toBe(6);
  });

  it('exports the daily register with the fingerprint of the file', async () => {
    const json = await s.secretary.get(`/protocol/daily-register?date=${today}`);
    expect(json.statusCode).toBe(200);
    const register = json.json();
    expect(register.entries.map((e: { number: number }) => e.number)).toEqual([1, 2, 3, 4, 5, 6]);
    const csv = await s.secretary.get(`/protocol/daily-register?date=${today}&format=csv`);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(sha256(csv.rawPayload)).toBe(register.sha256);
    expect(csv.headers['x-register-sha256']).toBe(register.sha256);
    const lines = csv.body.trim().split('\r\n');
    expect(lines).toHaveLength(7);
    expect(lines[1]).toContain(`0000001/${year}`);
    expect(lines[1]).toContain('Autorizzazione del DS prot. 6');
    const empty = (await s.secretary.get('/protocol/daily-register?date=2020-01-01')).json();
    expect(empty.entries).toEqual([]);
    expect(error(await s.teacher.client.get(`/protocol/daily-register?date=${today}`))).toEqual([
      403,
      'protocol_access_required',
    ]);
  });

  it('keeps a reserved entry to the principal, the DSGA, its registrant and who is named', async () => {
    const dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    const studentsOffice = await addMember(s, 'admin_assistant_students', 'Ufficio alunni');
    const staffOffice = await addMember(s, 'admin_assistant_staff', 'Ufficio personale');
    const reserved = await s.secretary.post('/protocol/entries', {
      direction: 'incoming',
      correspondent: 'Procura della Repubblica',
      subject: 'Richiesta di informazioni su un alunno',
      classId: ids.class,
      reserved: true,
      reservedFor: [staffOffice.userId],
    });
    expect(reserved.statusCode).toBe(201);
    const id = reserved.json().id;
    const seenBy = async (client: Client) =>
      (await client.get(`/protocol/entries?year=${year}`))
        .json()
        .find((e: { id: string }) => e.id === id);
    // The number stays in the register for every reader; the content does not.
    expect(await seenBy(studentsOffice.client)).toMatchObject({
      reserved: true,
      correspondent: 'Riservato',
      subject: 'Riservato',
    });
    expect(error(await studentsOffice.client.get(`/protocol/entries/${id}`))).toEqual([
      403,
      'reserved_entry',
    ]);
    for (const reader of [principal.client, dsga.client, s.secretary, staffOffice.client])
      expect((await seenBy(reader)).subject).toBe('Richiesta di informazioni su un alunno');
    expect((await dsga.client.get(`/protocol/entries/${id}`)).statusCode).toBe(200);
  });

  it('keeps a fascicolo on a class of the titolario, numbered, with its entries', async () => {
    const open = (subject: string) =>
      s.secretary.post('/protocol/files', { classId: ids.class, subject });
    expect(
      error(
        await s.teacher.client.post('/protocol/files', { classId: ids.class, subject: 'Gara' }),
      ),
    ).toEqual([403, 'protocol_register_required']);
    const first = await created(open('Gara per il servizio di trasporto'));
    const second = await created(open('Gara per le uscite didattiche'));
    const entry = await created(
      s.secretary.post('/protocol/entries', {
        direction: 'outgoing',
        correspondent: 'Ditta di trasporti',
        subject: 'Lettera di invito alla gara',
        classId: ids.class,
      }),
    );
    await created(s.secretary.post(`/protocol/files/${first}/entries`, { entryId: entry }));
    expect(
      error(await s.secretary.post(`/protocol/files/${first}/entries`, { entryId: entry })),
    ).toEqual([409, 'already_exists']);
    const file = (await s.secretary.get(`/protocol/files/${first}`)).json();
    expect(file).toMatchObject({
      classificationCode: 'VII.1',
      number: 1,
      signature: `VII.1/${year}/1`,
    });
    expect(file.entries).toMatchObject([
      { entryId: entry, subject: 'Lettera di invito alla gara' },
    ]);
    expect((await s.secretary.get(`/protocol/files/${second}`)).json().number).toBe(2);
    await created(s.secretary.post(`/protocol/files/${first}/close`));
    expect(
      error(await s.secretary.post(`/protocol/files/${first}/entries`, { entryId: entry })),
    ).toEqual([422, 'file_closed']);
    expect(error(await s.teacher.client.get(`/protocol/files/${first}`))).toEqual([
      403,
      'protocol_access_required',
    ]);
  });

  // TEST-1: who must be refused.
  it('keeps the titolario and the entries away from the teachers', async () => {
    expect(
      error(await s.teacher.client.post('/protocol/classes', { code: 'IX', title: 'Altro' })),
    ).toEqual([403, 'protocol_cancel_required']);
    expect(error(await s.teacher.client.get(`/protocol/entries/${ids.first}`))).toEqual([
      403,
      'protocol_access_required',
    ]);
  });
});
