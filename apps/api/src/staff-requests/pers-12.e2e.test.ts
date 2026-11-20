import { DEFAULT_STAFF_ABSENCE_RULES } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { inspectPdf } from '../../test/pdf-ua';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

type Member = { userId: string; client: Client };

// Fixed dates of one school year (2026/27): illness and leaves have no notice, so they may be past.
const ON = '2026-11-08';

/**
 * Decrees of absence and counts by kind of contract (PERS-12): the school's rules
 * (`/school/staff-absence-settings`), the counts in the balance, the decree protocolled outgoing.
 */
describe.skipIf(!HAS_TEST_DATABASE)('personnel desk: decrees and counts (PERS-12)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;
  let substitute: Member;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    substitute = await addMember(s, 'teacher', 'Prof. Supplente');
    await created(
      s.secretary.post('/staff-requests/contracts', {
        userId: substitute.userId,
        validFrom: '2026-09-01',
        employmentKind: 'fixed_term_june',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('reads the default rules and lets only the presidenza change them, within the rules', async () => {
    const settings = (await s.teacher.client.get('/school/staff-absence-settings')).json();
    expect(settings).toMatchObject({
      illnessFirstDaysWithheld: 10,
      withheldKinds: ['strike'],
      decreeOnApproval: false,
    });
    expect(settings.illness.permanent.protectedDays).toBe(540);
    expect(error(await s.teacher.client.post('/school/staff-absence-settings', settings))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await principal.client.post('/school/staff-absence-settings', {
          ...settings,
          withheldKinds: ['illness'],
        }),
      ),
    ).toEqual([400, 'illness_in_kinds']);
  });

  it('counts the illness of a fixed-term substitute by pay, and withholds its first days', async () => {
    // 40 days: the first 30 at full pay, then 50%.
    ids.illness = await created(
      substitute.client.post('/staff-requests', {
        kind: 'illness',
        startsOn: '2026-09-14',
        endsOn: '2026-10-23',
      }),
    );
    const balance = (await substitute.client.get(`/staff-requests/balance?date=${ON}`)).json();
    expect(balance.absences).toMatchObject({
      employmentGroup: 'fixed_term',
      illness: { days: 40, protectedDays: 270, remainingDays: 230, nextDayPercent: 50 },
      illnessDaysByPay: [
        { percent: 100, days: 30 },
        { percent: 50, days: 10 },
      ],
      firstDaysWithheld: 10,
      unpaidDays: 0,
    });
  });

  it('lets the office issue the decree once, protocolled and read by the applicant', async () => {
    expect(error(await s.teacher.client.get('/staff-requests/decrees/to-issue'))).toEqual([
      403,
      'role_required',
    ]);
    const toIssue = (await s.secretary.get('/staff-requests/decrees/to-issue')).json();
    expect(toIssue.map((r: { id: string }) => r.id)).toContain(ids.illness);
    expect(
      error(await substitute.client.post(`/staff-requests/${ids.illness}/decree`, {})),
    ).toEqual([403, 'role_required']);
    const issued = await s.secretary.post(`/staff-requests/${ids.illness}/decree`, {});
    expect(issued.statusCode).toBe(201);
    const decree = issued.json();
    expect(decree.protocolSignature).toMatch(/^\d{7}\/\d{4}$/);
    expect(decree.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(error(await s.secretary.post(`/staff-requests/${ids.illness}/decree`, {}))).toEqual([
      422,
      'decree_already_issued',
    ]);

    const pdf = await substitute.client.get(`/staff-requests/${ids.illness}/decree/pdf`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.body.startsWith('%PDF')).toBe(true);
    // Tagged, in Italian (A11Y-15).
    expect(inspectPdf(pdf.rawPayload)).toMatchObject({
      structTreeRoot: true,
      marked: true,
      lang: 'it-IT',
      displayDocTitle: true,
      fontsEmbedded: true,
      untaggedOperators: 0,
    });
    expect(
      error(await s.otherTeacher.client.get(`/staff-requests/${ids.illness}/decree/pdf`)),
    ).toEqual([403, 'role_required']);

    const mine = (await substitute.client.get('/staff-requests/mine')).json();
    expect(mine.find((r: { id: string }) => r.id === ids.illness)).toMatchObject({
      decreeId: decree.id,
      decreeProtocolSignature: decree.protocolSignature,
    });
    const after = (await s.secretary.get('/staff-requests/decrees/to-issue')).json();
    expect(after.map((r: { id: string }) => r.id)).not.toContain(ids.illness);
  });

  it('issues no decree for a request still pending', async () => {
    const pending = await created(
      s.teacher.client.post('/staff-requests', {
        kind: 'leave',
        startsOn: '2027-03-01',
        endsOn: '2027-03-02',
      }),
    );
    expect(error(await s.secretary.post(`/staff-requests/${pending}/decree`, {}))).toEqual([
      422,
      'not_an_absence',
    ]);
    expect(error(await s.teacher.client.get(`/staff-requests/${pending}/decree/pdf`))).toEqual([
      404,
      'decree_not_found',
    ]);
  });

  it('reduces ferie for the kinds the school chose, and issues the decree with the approval', async () => {
    const saved = await principal.client.post('/school/staff-absence-settings', {
      ...DEFAULT_STAFF_ABSENCE_RULES,
      holidayReducingKinds: ['leave'],
      seniorityReducingKinds: ['leave'],
      decreeOnApproval: true,
    });
    expect(saved.statusCode).toBe(201);
    const leave = await created(
      substitute.client.post('/staff-requests', {
        kind: 'leave',
        startsOn: '2026-10-26',
        endsOn: '2026-11-24',
      }),
    );
    const decided = await principal.client.post(`/staff-requests/${leave}/decide`, {
      status: 'approved',
    });
    expect(decided.statusCode).toBe(201);
    const mine = (await substitute.client.get('/staff-requests/mine')).json();
    expect(mine.find((r: { id: string }) => r.id === leave).decreeProtocolSignature).toMatch(
      /^\d{7}\/\d{4}$/,
    );
    // 30 days of leave: 32 × 30 / 365 ≈ 3 days of ferie lost.
    const balance = (await substitute.client.get(`/staff-requests/balance?date=${ON}`)).json();
    expect(balance.absences).toMatchObject({ holidayReductionDays: 3, seniorityReductionDays: 30 });
    expect(balance.holidayDays.allowed).toBe(29);
  });
});
