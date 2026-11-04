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

/** Report, review, payment: from an accepted appointment to the payroll prospect. */
describe.skipIf(!HAS_TEST_DATABASE)('settlement of the appointments, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let hourly: string;
  let lump: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    dsga = await addMember(s, 'dsga', 'Dsga Gialli');
    const fundId = await created(
      dsga.client.post('/compensation/funds', {
        schoolYearId: s.yearId,
        kind: 'school_fund',
        title: 'FIS',
        amountCents: 100_000,
      }),
    );
    const lineId = await created(
      dsga.client.post(`/compensation/funds/${fundId}/lines`, {
        title: 'Progetti',
        basis: 'lump_sum',
        lumpSumCents: 60_000,
      }),
    );
    const issue = (extra: Record<string, unknown>) =>
      principal.client.post('/appointments', {
        lineId,
        userIds: [s.teacher.userId],
        title: 'Progetto',
        duties: 'Cura il progetto.',
        startsOn: '2026-09-01',
        endsOn: '2027-06-30',
        respondBy: '2027-06-01',
        ...extra,
      });
    hourly = (
      await issue({
        title: 'Commissione orario',
        basis: 'hourly',
        hours: 10,
        hourlyRateCents: 1750,
      })
    ).json().ids[0];
    lump = (
      await issue({ title: 'Referente teatro', basis: 'lump_sum', lumpSumCents: 30_000 })
    ).json().ids[0];
  });

  afterAll(async () => {
    await h?.close();
  });

  it('wants an accepted appointment, and hours only when paid by the hour', async () => {
    expect(
      error(
        await s.teacher.client.post(`/appointments/${hourly}/report`, {
          hoursDone: 8,
          activities: 'Orario provvisorio e definitivo',
        }),
      ),
    ).toEqual([422, 'not_accepted']);
    await created(s.teacher.client.post(`/appointments/${hourly}/accept`));
    await created(s.teacher.client.post(`/appointments/${lump}/accept`));
    expect(
      error(
        await s.teacher.client.post(`/appointments/${hourly}/report`, { activities: 'Orario' }),
      ),
    ).toEqual([400, 'hours_required']);
    expect(
      error(
        await s.otherTeacher.client.post(`/appointments/${hourly}/report`, {
          hoursDone: 8,
          activities: 'Orario',
        }),
      ),
    ).toEqual([404, 'appointment_not_found']);
  });

  it('is reviewed by the principal up to what is due, then paid by the DSGA', async () => {
    // 12 hours declared, 10 appointed: 10 × 17,50 are due.
    const first = await created(
      s.teacher.client.post(`/appointments/${hourly}/report`, {
        hoursDone: 12,
        activities: 'Orario provvisorio e definitivo',
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/appointments/${hourly}/report`, {
          hoursDone: 5,
          activities: 'Di nuovo',
        }),
      ),
    ).toEqual([409, 'already_reported']);
    expect(
      error(
        await dsga.client.post(`/appointments/reports/${first}/review`, { decision: 'approve' }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await principal.client.post(`/appointments/reports/${first}/review`, {
          decision: 'approve',
          approvedCents: 17_501,
        }),
      ),
    ).toEqual([400, 'over_due']);
    await created(
      principal.client.post(`/appointments/reports/${first}/review`, {
        decision: 'reject',
        note: 'Allega il calendario degli incontri',
      }),
    );
    // Rejected: the teacher reports again.
    const second = await created(
      s.teacher.client.post(`/appointments/${hourly}/report`, {
        hoursDone: 9,
        activities: 'Orario provvisorio e definitivo; incontri del 3/9, 10/9, 17/9',
      }),
    );
    await created(
      principal.client.post(`/appointments/reports/${second}/review`, { decision: 'approve' }),
    );
    const third = await created(
      s.teacher.client.post(`/appointments/${lump}/report`, { activities: 'Spettacolo di maggio' }),
    );
    // Not approved yet: not payable.
    expect(
      error(
        await dsga.client.post('/appointments/reports/pay', {
          reportIds: [second, third],
          paidOn: '2027-08-20',
        }),
      ),
    ).toEqual([422, 'not_payable']);
    await created(
      principal.client.post(`/appointments/reports/${third}/review`, {
        decision: 'approve',
        approvedCents: 25_000,
        note: 'Ridotto: una replica annullata',
      }),
    );

    const payroll = (
      await dsga.client.get(`/appointments/payroll?schoolYearId=${s.yearId}`)
    ).json();
    expect(payroll.map((p: { approvedCents: number }) => p.approvedCents).sort()).toEqual([
      15_750, 25_000,
    ]);
    expect(
      error(await s.teacher.client.get(`/appointments/payroll?schoolYearId=${s.yearId}`)),
    ).toEqual([403, 'role_required']);

    const paid = await dsga.client.post('/appointments/reports/pay', {
      reportIds: [second, third],
      paidOn: '2027-08-20',
      paymentReference: 'Cedolino unico, agosto 2027',
    });
    expect(paid.statusCode).toBe(201);
    expect(
      error(
        await dsga.client.post('/appointments/reports/pay', {
          reportIds: [second],
          paidOn: '2027-08-21',
        }),
      ),
    ).toEqual([422, 'not_payable']);

    const csv = await dsga.client.get(`/appointments/payroll.csv?schoolYearId=${s.yearId}`);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body).toContain('157,50');
    expect(csv.body).toContain('Cedolino unico, agosto 2027');

    const budget = (await dsga.client.get(`/compensation?schoolYearId=${s.yearId}`)).json();
    expect(budget.totals.paidCents).toBe(40_750);
    const mine = (await s.teacher.client.get('/appointments/mine')).json();
    expect(mine.map((a: { report: { state: string } | null }) => a.report?.state).sort()).toEqual([
      'paid',
      'paid',
    ]);
  });
});
