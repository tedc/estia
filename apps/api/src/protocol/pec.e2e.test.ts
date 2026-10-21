import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { PEC_GATEWAY } from '../common/tokens';
import { type FakePecGateway, sha256Of } from './pec-gateway';

/** A PEC received is protocolled once, incoming, with the fingerprint of the whole message. */
describe.skipIf(!HAS_TEST_DATABASE)('PEC and protocol', () => {
  let h: Harness;
  let s: SchoolFixture;
  let pec: FakePecGateway;
  let classId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    pec = h.app.get<FakePecGateway>(PEC_GATEWAY);
    const principal = await addMember(s, 'principal', 'Dirigente');
    await principal.client.post('/protocol/classes/defaults');
    const classes = (await s.secretary.get('/protocol/classes')).json();
    classId = classes.find((c: { code: string }) => c.code === 'VII.1').id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('protocols an incoming PEC with its hash, and only once', async () => {
    const message = pec.deliver(s.schoolId, {
      messageId: '<opec.20261021.1@pec.example.it>',
      from: 'ufficio.scolastico@pec.example.it',
      subject: 'Nota sulle iscrizioni',
      receivedAt: new Date('2026-10-21T08:00:00Z'),
      eml: Buffer.from('From: ufficio.scolastico@pec.example.it\r\nSubject: Nota\r\n\r\nTesto'),
    });
    expect(error(await s.teacher.client.post('/protocol/pec/fetch', { classId }))).toEqual([
      403,
      'protocol_register_required',
    ]);
    const first = (await s.secretary.post('/protocol/pec/fetch', { classId })).json();
    expect(first.registered).toEqual([
      expect.objectContaining({
        messageId: message.messageId,
        documentSha256: sha256Of(message.eml),
      }),
    ]);
    const again = (await s.secretary.post('/protocol/pec/fetch', { classId })).json();
    expect(again).toEqual({ registered: [], alreadyRegistered: 1 });
    const year = new Date().getFullYear();
    const entries = (await s.secretary.get(`/protocol/entries?year=${year}`)).json();
    expect(entries).toContainEqual(
      expect.objectContaining({
        direction: 'incoming',
        correspondent: 'ufficio.scolastico@pec.example.it',
        documentSha256: sha256Of(message.eml),
      }),
    );
  });

  it('sends a PEC protocolled outgoing', async () => {
    const sent = (
      await s.secretary.post('/protocol/pec/send', {
        to: 'comune@pec.example.it',
        subject: 'Richiesta di manutenzione',
        body: 'Si segnala il guasto della caldaia.',
        classId,
      })
    ).json();
    expect(sent.signature).toMatch(/^\d{7}\/\d{4}$/);
    expect(pec.sent.at(-1)?.message.to).toBe('comune@pec.example.it');
  });
});
