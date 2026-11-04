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

/** The DSGA records the MOF of the year and its split; the budget is never exceeded. */
describe.skipIf(!HAS_TEST_DATABASE)('MOF budget, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let dsga: { userId: string; client: Client };
  let principal: { userId: string; client: Client };
  const fund = (extra: Record<string, unknown> = {}) => ({
    schoolYearId: s.yearId,
    kind: 'school_fund',
    title: 'FIS 2026/27',
    amountCents: 100_000,
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'Dsga Gialli');
    principal = await addMember(s, 'principal', 'Dirigente Neri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets only the DSGA and the principal see and write the budget', async () => {
    expect(error(await s.teacher.client.post('/compensation/funds', fund()))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.secretary.get(`/compensation?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post('/compensation/funds', fund({ title: 'Prova DS' })));
  });

  it('splits an allocation into lines up to what is available, then wants a variation', async () => {
    const id = await created(dsga.client.post('/compensation/funds', fund()));
    const line = await created(
      dsga.client.post(`/compensation/funds/${id}/lines`, {
        title: 'Coordinatori di classe',
        basis: 'hourly',
        hours: 40,
        hourlyRateCents: 1750,
      }),
    );
    // 70.000 split, 30.000 left: a lump sum of 30.001 is refused.
    const over = await dsga.client.post(`/compensation/funds/${id}/lines`, {
      title: 'Commissione orario',
      basis: 'lump_sum',
      lumpSumCents: 30_001,
    });
    expect(error(over)).toEqual([422, 'over_budget']);
    expect(over.json().error.message).toContain('300,00');
    expect(
      error(
        await dsga.client.post(`/compensation/funds/${id}/lines`, {
          title: 'Misto',
          basis: 'lump_sum',
          hours: 2,
          lumpSumCents: 100,
        }),
      ),
    ).toEqual([400, 'mixed_basis']);
    // A cut below what is split is refused; a motivated addition makes room.
    expect(
      error(
        await dsga.client.post(`/compensation/funds/${id}/variations`, {
          deltaCents: -30_001,
          reason: 'Economia',
        }),
      ),
    ).toEqual([422, 'over_budget']);
    const variation = await created(
      dsga.client.post(`/compensation/funds/${id}/variations`, {
        deltaCents: 10_000,
        reason: 'Economie dell’anno precedente',
      }),
    );
    await created(
      dsga.client.post(`/compensation/funds/${id}/lines`, {
        title: 'Commissione orario',
        basis: 'lump_sum',
        lumpSumCents: 40_000,
      }),
    );
    // The addition is now spent: cancelling it would overrun the budget.
    expect(
      error(
        await dsga.client.post(`/compensation/variations/${variation}/cancel`, {
          reason: 'Errore',
        }),
      ),
    ).toEqual([422, 'over_budget']);
    expect(
      error(await dsga.client.post(`/compensation/funds/${id}/cancel`, { reason: 'Errore' })),
    ).toEqual([422, 'fund_has_lines']);
    await created(dsga.client.post(`/compensation/lines/${line}/cancel`, { reason: 'Rifatta' }));

    const budget = (await dsga.client.get(`/compensation?schoolYearId=${s.yearId}`)).json();
    const fis = budget.funds.find((f: { id: string }) => f.id === id);
    expect(fis).toMatchObject({
      amountCents: 100_000,
      budgetCents: 110_000,
      budgetStateCents: 145_970,
      distributedCents: 40_000,
      availableCents: 70_000,
    });
    expect(fis.lines.map((l: { cancelled: boolean }) => l.cancelled)).toEqual([true, false]);
    expect(budget.totals.budgetCents).toBe(210_000);
    expect(budget.ccnlRates[0]).toMatchObject({ cents: 3850 });
  });

  it('keeps another school out', async () => {
    const id = await created(dsga.client.post('/compensation/funds', fund()));
    const otherDsga = await addMember(other, 'dsga', 'Dsga Altro');
    expect(
      error(
        await otherDsga.client.post(`/compensation/funds/${id}/lines`, {
          title: 'Voce',
          basis: 'lump_sum',
          lumpSumCents: 100,
        }),
      ),
    ).toEqual([404, 'fund_not_found']);
    expect(error(await otherDsga.client.post('/compensation/funds', fund()))).toEqual([
      404,
      'school_year_not_found',
    ]);
  });
});
