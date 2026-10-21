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

// TASK PROT-3: togli lo skip e fallo passare.
// PEC in and out through an interface with drivers (like `src/storage/storage.ts`): a `fake` one
// for development and tests, whose incoming messages are simulated by the office. An incoming PEC is
// protocolled with the fingerprint of the whole message (.eml); an outgoing entry is sent by PEC
// and keeps the receipts (accettazione, consegna).
describe.skip('PEC in and out (PROT-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let classId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    await principal.client.post('/protocol/classes/defaults');
    classId = (await s.secretary.get('/protocol/classes')).json()[0].id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('protocols an incoming PEC with the fingerprint of the message', async () => {
    ids.message = await created(
      s.secretary.post('/protocol/pec/simulate-incoming', {
        from: 'usr.test@postacert.example',
        subject: 'Nota sugli esami di Stato',
        text: 'Si trasmette la nota in allegato.',
      }),
    );
    expect(error(await s.teacher.client.get('/protocol/pec/inbox'))).toEqual([
      403,
      'protocol_access_required',
    ]);
    const [message] = (await s.secretary.get('/protocol/pec/inbox')).json();
    expect(message).toMatchObject({
      id: ids.message,
      from: 'usr.test@postacert.example',
      subject: 'Nota sugli esami di Stato',
      protocolEntryId: null,
      sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    const registered = await s.secretary.post(`/protocol/pec/inbox/${ids.message}/register`, {
      classId,
    });
    expect(registered.statusCode).toBe(201);
    expect(registered.json()).toMatchObject({ documentSha256: message.sha256 });
    const entry = (await s.secretary.get(`/protocol/entries/${registered.json().id}`)).json();
    expect(entry).toMatchObject({
      direction: 'incoming',
      correspondent: 'usr.test@postacert.example',
      subject: 'Nota sugli esami di Stato',
    });
    // Once only.
    expect(
      error(await s.secretary.post(`/protocol/pec/inbox/${ids.message}/register`, { classId })),
    ).toEqual([422, 'pec_already_registered']);
  });

  it('sends an outgoing entry by PEC and keeps the receipts', async () => {
    const entry = await created(
      s.secretary.post('/protocol/entries', {
        direction: 'outgoing',
        correspondent: 'Comune di Esempio',
        subject: 'Richiesta di manutenzione',
        classId,
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/protocol/entries/${entry}/send-pec`, {
          to: 'protocollo@pec.comune.example',
        }),
      ),
    ).toEqual([403, 'protocol_register_required']);
    const sent = await s.secretary.post(`/protocol/entries/${entry}/send-pec`, {
      to: 'protocollo@pec.comune.example',
    });
    expect(sent.statusCode).toBe(201);
    expect(sent.json()).toMatchObject({
      status: 'delivered',
      receipts: [
        expect.objectContaining({ kind: 'acceptance' }),
        expect.objectContaining({ kind: 'delivery' }),
      ],
    });
    // An incoming entry is not sent.
    expect(
      error(
        await s.secretary.post(`/protocol/entries/${ids.message}/send-pec`, {
          to: 'x@pec.example',
        }),
      )[0],
    ).toBeGreaterThanOrEqual(400);
  });
});
