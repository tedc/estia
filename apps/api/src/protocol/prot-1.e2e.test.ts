import { protocolEntries, protocolPreservations } from '@registro/db';
import { addDays } from '@registro/domain';
import { eq } from 'drizzle-orm';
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

// The daily register goes to the preservation service (conservatore) the day after, once, through
// an interface with drivers like `src/payment-gateway/` (a `fake` one for development and tests).
describe.skipIf(!HAS_TEST_DATABASE)('daily register sent to preservation (PROT-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const today = todayInItaly();
  const yesterday = addDays(today, -1);
  // A well-formed fingerprint, for the calls refused before it is compared with the register.
  const EMPTY_SHA = '0'.repeat(64);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  /** The fingerprint of the daily register as the secretary downloads it. */
  async function registerSha(date: string): Promise<string> {
    return (await s.secretary.get(`/protocol/daily-register?date=${date}`)).json().sha256;
  }

  it('sends the register of a past day once, recording the outcome', async () => {
    expect(
      error(await s.teacher.client.post('/protocol/preservations', { date: yesterday })),
    ).toEqual([403, 'protocol_access_required']);
    // The register of today is still open.
    expect(error(await s.secretary.post('/protocol/preservations', { date: today }))).toEqual([
      422,
      'register_day_not_over',
    ]);
    const sent = await s.secretary.post('/protocol/preservations', { date: yesterday });
    expect(sent.statusCode).toBe(201);
    const register = (await s.secretary.get(`/protocol/daily-register?date=${yesterday}`)).json();
    expect(sent.json()).toMatchObject({
      date: yesterday,
      status: 'sent',
      // The fingerprint of the CSV of the daily register, the same the register shows.
      sha256: register.sha256,
      // The id the preservation service gave the package (the fake one starts with FAKE-).
      packageId: expect.stringMatching(/^FAKE-/),
    });
    expect(error(await s.secretary.post('/protocol/preservations', { date: yesterday }))).toEqual([
      409,
      'already_exists',
    ]);
    const list = (
      await s.secretary.get(`/protocol/preservations?from=${yesterday}&to=${today}`)
    ).json();
    expect(list).toEqual([expect.objectContaining({ date: yesterday, status: 'sent' })]);
  });

  it('keeps a refused sending as failed, to be sent again', async () => {
    const twoDaysAgo = addDays(today, -2);
    // The fake driver refuses a package when asked to (like simulate-payment for payments).
    const refused = await created(
      s.secretary.post('/protocol/preservations', { date: twoDaysAgo, simulateRefusal: true }),
    );
    const [row] = (
      await s.secretary.get(`/protocol/preservations?from=${twoDaysAgo}&to=${twoDaysAgo}`)
    ).json();
    expect(row).toMatchObject({ id: refused, status: 'failed' });
    const again = await s.secretary.post(`/protocol/preservations/${refused}/retry`, {});
    expect(again.json()).toMatchObject({ status: 'sent' });
  });

  it('follows the school: by hand on the portal, empty days skipped, its own deadline', async () => {
    const threeDaysAgo = addDays(today, -3);
    const fourDaysAgo = addDays(today, -4);
    expect((await s.secretary.get('/school/preservation-settings')).json()).toEqual({
      mode: 'service',
      sendsEmptyDays: true,
      deadlineWorkingDays: 1,
      workingSaturday: false,
    });
    expect(
      error(
        await s.secretary.post('/school/preservation-settings', {
          mode: 'manual',
          sendsEmptyDays: true,
          deadlineWorkingDays: 1,
          workingSaturday: false,
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post('/school/preservation-settings', {
        mode: 'manual',
        sendsEmptyDays: false,
        deadlineWorkingDays: 2,
        workingSaturday: false,
      }),
    );
    // The school delivers by hand: the conservatore is not called without the package id.
    expect(
      error(await s.secretary.post('/protocol/preservations', { date: threeDaysAgo })),
    ).toEqual([422, 'package_id_required']);
    // And it does not send a day with no entry.
    expect(
      error(
        await s.secretary.post('/protocol/preservations', {
          date: threeDaysAgo,
          packageId: 'PDV-2026-0001',
          sha256: EMPTY_SHA,
        }),
      ),
    ).toEqual([422, 'register_day_empty']);
    // The due days follow the same choice: empty ones are not listed.
    expect(
      (await s.secretary.get(`/protocol/preservations/due?from=${fourDaysAgo}&to=${today}`)).json(),
    ).toEqual([]);
    await created(
      principal.client.post('/school/preservation-settings', {
        mode: 'manual',
        sendsEmptyDays: true,
        deadlineWorkingDays: 2,
        workingSaturday: false,
      }),
    );
    const due = (
      await s.secretary.get(`/protocol/preservations/due?from=${fourDaysAgo}&to=${threeDaysAgo}`)
    ).json();
    expect(due.map((d: { date: string }) => d.date)).toEqual([fourDaysAgo, threeDaysAgo]);
    // By hand the office says which file it uploaded: it must be the register of that day.
    expect(
      error(
        await s.secretary.post('/protocol/preservations', {
          date: threeDaysAgo,
          packageId: 'PDV-2026-0001',
        }),
      ),
    ).toEqual([422, 'sha256_required']);
    expect(
      error(
        await s.secretary.post('/protocol/preservations', {
          date: threeDaysAgo,
          packageId: 'PDV-2026-0001',
          sha256: 'f'.repeat(64),
        }),
      ),
    ).toEqual([422, 'sha256_mismatch']);
    const manual = await s.secretary.post('/protocol/preservations', {
      date: threeDaysAgo,
      packageId: 'PDV-2026-0001',
      sha256: await registerSha(threeDaysAgo),
    });
    expect(manual.statusCode).toBe(201);
    expect(manual.json()).toMatchObject({
      status: 'sent',
      channel: 'manual',
      packageId: 'PDV-2026-0001',
      attempts: 1,
    });
    // A refusal is simulated only through the fake conservatore, not on a delivery by hand.
    expect(
      error(
        await s.secretary.post('/protocol/preservations', {
          date: fourDaysAgo,
          packageId: 'PDV-2026-0002',
          sha256: EMPTY_SHA,
          simulateRefusal: true,
        }),
      ),
    ).toEqual([422, 'simulation_unavailable']);
    await created(
      principal.client.post('/school/preservation-settings', {
        mode: 'service',
        sendsEmptyDays: true,
        deadlineWorkingDays: 1,
        workingSaturday: false,
      }),
    );
  });

  it('sends again by hand when the conservatore refuses, never a sent one', async () => {
    const fiveDaysAgo = addDays(today, -5);
    const refused = await created(
      s.secretary.post('/protocol/preservations', { date: fiveDaysAgo, simulateRefusal: true }),
    );
    const byHand = await s.secretary.post(`/protocol/preservations/${refused}/retry`, {
      packageId: 'PDV-2026-0003',
      sha256: await registerSha(fiveDaysAgo),
    });
    expect(byHand.json()).toMatchObject({ status: 'sent', channel: 'manual', attempts: 2 });
    expect(error(await s.secretary.post(`/protocol/preservations/${refused}/retry`, {}))).toEqual([
      422,
      'already_sent',
    ]);
    expect(
      error(await s.teacher.client.get(`/protocol/preservations?from=${fiveDaysAgo}&to=${today}`)),
    ).toEqual([403, 'protocol_access_required']);
  });

  it('records by hand the fingerprint of the file the office uploaded, masked or full', async () => {
    const sixDaysAgo = addDays(today, -6);
    const studentsOffice = await addMember(s, 'admin_assistant_students', 'Ufficio alunni');
    await principal.client.post('/protocol/classes/defaults');
    const classId = (await s.secretary.get('/protocol/classes')).json()[0].id;
    const entry = await created(
      s.secretary.post('/protocol/entries', {
        direction: 'incoming',
        correspondent: 'Procura della Repubblica',
        subject: 'Richiesta di informazioni su un alunno',
        classId,
        reserved: true,
      }),
    );
    // Registered six days ago (the API registers only now).
    await h.owner.db
      .update(protocolEntries)
      .set({ registeredAt: new Date(`${sixDaysAgo}T10:00:00+01:00`) })
      .where(eq(protocolEntries.id, entry));
    const masked = (
      await studentsOffice.client.get(`/protocol/daily-register?date=${sixDaysAgo}`)
    ).json().sha256;
    const full = (await principal.client.get(`/protocol/daily-register?date=${sixDaysAgo}`)).json()
      .sha256;
    expect(masked).not.toBe(full);
    // The office uploaded the register it could download, with the reserved entry masked.
    const byHand = await s.secretary.post('/protocol/preservations', {
      date: sixDaysAgo,
      packageId: 'PDV-2026-0004',
      sha256: 'e'.repeat(64),
    });
    expect(error(byHand)).toEqual([422, 'sha256_mismatch']);
    const recorded = await studentsOffice.client.post('/protocol/preservations', {
      date: sixDaysAgo,
      packageId: 'PDV-2026-0004',
      sha256: masked,
    });
    expect(recorded.statusCode).toBe(201);
    expect(recorded.json()).toMatchObject({ status: 'sent', sha256: masked, entryCount: 1 });
  });

  it('does not send again a register while the conservatore has not answered yet', async () => {
    const sevenDaysAgo = addDays(today, -7);
    const refused = await created(
      s.secretary.post('/protocol/preservations', { date: sevenDaysAgo, simulateRefusal: true }),
    );
    // As if a retry had just handed it to the conservatore, still without an answer.
    const stuck = (at: Date) =>
      h.owner.db
        .update(protocolPreservations)
        .set({ status: 'pending', failureReason: null, lastAttemptAt: at })
        .where(eq(protocolPreservations.id, refused));
    await stuck(new Date());
    expect(error(await s.secretary.post(`/protocol/preservations/${refused}/retry`, {}))).toEqual([
      409,
      'delivery_in_progress',
    ]);
    // A delivery left pending long ago (the process stopped) is sent again.
    await stuck(new Date(Date.now() - 60 * 60_000));
    const again = await s.secretary.post(`/protocol/preservations/${refused}/retry`, {});
    expect(again.json()).toMatchObject({ status: 'sent' });
  });
});
