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

// TASK PROT-5: togli lo skip e fallo passare.
// The emergency register (DPR 445/2000, art. 63): opened by the principal when the system cannot be
// used, with its own numbering; when closed its entries are carried into the ordinary register in
// order, each linked to its emergency number.
describe.skip('emergency protocol register (PROT-5)', () => {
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
    const carried: { emergencyNumber: number; entryId: string; number: number }[] =
      closed.json().carried;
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
  });
});
