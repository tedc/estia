import { addDays } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

// TASK PROT-1: togli lo skip e fallo passare.
// The daily register goes to the preservation service (conservatore) the day after, once, through
// an interface with drivers like `src/payment-gateway/` (a `fake` one for development and tests).
describe.skip('daily register sent to preservation (PROT-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const today = todayInItaly();
  const yesterday = addDays(today, -1);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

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
});
