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

// The emergency register (DPR 445/2000, art. 63): opened by the principal when the system cannot be
// used, with its own numbering; when closed its entries are carried into the ordinary register in
// order, each linked to its emergency number.
describe.skipIf(!HAS_TEST_DATABASE)('emergency protocol register (PROT-5)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let classId: string;
  const ids: Record<string, string> = {};
  const entry = (subject: string) => ({
    direction: 'incoming',
    correspondent: 'Ufficio scolastico regionale',
    subject,
    classId,
    registeredAt: '2026-10-20T09:15:00+02:00',
  });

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

  it('is opened by the principal with a reason, and numbers its own entries', async () => {
    const open = { startedAt: '2026-10-20T08:00:00+02:00', reason: 'Interruzione della rete' };
    expect(error(await s.secretary.post('/protocol/emergency-registers', open))).toEqual([
      403,
      'role_required',
    ]);
    ids.register = await created(principal.client.post('/protocol/emergency-registers', open));
    const first = await s.secretary.post(
      `/protocol/emergency-registers/${ids.register}/entries`,
      entry('Nota urgente'),
    );
    expect(first.json()).toMatchObject({ number: 1, signature: expect.stringMatching(/^E/) });
    await created(
      s.secretary.post(`/protocol/emergency-registers/${ids.register}/entries`, entry('Seconda')),
    );
  });

  it('carries the entries into the ordinary register when closed, linked both ways', async () => {
    expect(
      error(await s.secretary.post(`/protocol/emergency-registers/${ids.register}/close`, {})),
    ).toEqual([403, 'role_required']);
    const closed = await principal.client.post(
      `/protocol/emergency-registers/${ids.register}/close`,
      { endedAt: '2026-10-20T12:00:00+02:00' },
    );
    expect(closed.statusCode).toBe(201);
    const carried: {
      emergencyNumber: number;
      entryId: string;
      number: number;
      signature: string;
    }[] = closed.json().carried;
    expect(carried.map((c) => c.emergencyNumber)).toEqual([1, 2]);
    // In the ordinary register, in the same order, without holes.
    expect(carried[1]?.number).toBe((carried[0]?.number ?? 0) + 1);
    const ordinary = (await s.secretary.get(`/protocol/entries/${carried[0]?.entryId}`)).json();
    expect(ordinary).toMatchObject({
      subject: 'Nota urgente',
      emergencySignature: expect.stringMatching(/^E/),
    });
    expect(
      error(
        await s.secretary.post(
          `/protocol/emergency-registers/${ids.register}/entries`,
          entry('Tardiva'),
        ),
      ),
    ).toEqual([422, 'emergency_register_closed']);
    const register = (
      await s.secretary.get(`/protocol/emergency-registers/${ids.register}`)
    ).json();
    expect(register.entries.map((e: { carriedSignature: string }) => e.carriedSignature)).toEqual(
      carried.map((c) => c.signature),
    );
  });

  it('keeps one register open at a time and entries within the interruption', async () => {
    ids.second = await created(
      principal.client.post('/protocol/emergency-registers', {
        startedAt: '2026-10-21T08:00:00+02:00',
        reason: 'Guasto del server',
      }),
    );
    expect(
      error(
        await principal.client.post('/protocol/emergency-registers', {
          startedAt: '2026-10-21T09:00:00+02:00',
          reason: 'Altro guasto',
        }),
      ),
    ).toEqual([422, 'emergency_register_open']);
    expect(
      error(
        await s.secretary.post(`/protocol/emergency-registers/${ids.second}/entries`, {
          ...entry('Troppo presto'),
          registeredAt: '2026-10-21T07:00:00+02:00',
        }),
      ),
    ).toEqual([422, 'emergency_time_invalid']);
    // One sequence per year until the school chooses otherwise: the third number of 2026.
    const third = await s.secretary.post(`/protocol/emergency-registers/${ids.second}/entries`, {
      ...entry('Terza'),
      registeredAt: '2026-10-21T08:30:00+02:00',
    });
    expect(third.json()).toMatchObject({ number: 3, signature: 'E0000003/2026' });
    expect(
      error(
        await principal.client.post(`/protocol/emergency-registers/${ids.second}/close`, {
          endedAt: '2026-10-21T08:10:00+02:00',
        }),
      ),
    ).toEqual([422, 'emergency_time_invalid']);
    expect(
      (
        await principal.client.post(`/protocol/emergency-registers/${ids.second}/close`, {
          endedAt: '2026-10-21T10:00:00+02:00',
        })
      ).statusCode,
    ).toBe(201);
  });

  it('follows the school: prefix, numbering by register, who authorises', async () => {
    const dsga = await addMember(s, 'dsga', 'DSGA');
    const settings = { prefix: 'EM', numbering: 'register', openers: ['principal', 'dsga'] };
    expect(error(await dsga.client.post('/school/emergency-protocol-settings', settings))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      (await principal.client.post('/school/emergency-protocol-settings', settings)).statusCode,
    ).toBe(201);
    expect((await s.secretary.get('/school/emergency-protocol-settings')).json()).toEqual(settings);
    const id = await created(
      dsga.client.post('/protocol/emergency-registers', {
        startedAt: '2026-10-22T08:00:00+02:00',
        reason: 'Manutenzione straordinaria',
      }),
    );
    const first = await s.secretary.post(`/protocol/emergency-registers/${id}/entries`, {
      ...entry('Nel terzo registro'),
      registeredAt: '2026-10-22T08:30:00+02:00',
    });
    expect(first.json()).toMatchObject({ number: 1, signature: 'EM3-0000001/2026' });
    expect(
      (
        await dsga.client.post(`/protocol/emergency-registers/${id}/close`, {
          endedAt: '2026-10-22T09:00:00+02:00',
        })
      ).statusCode,
    ).toBe(201);
    // The registers before keep the prefix they were opened with.
    const list = (await s.secretary.get('/protocol/emergency-registers')).json();
    expect(list.map((r: { prefix: string }) => r.prefix)).toEqual(['EM', 'E', 'E']);
  });
});
