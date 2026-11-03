import { notificationOutbox } from '@registro/db';
import { and, eq } from 'drizzle-orm';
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

/**
 * The principal issues appointments on a line of the MOF budget; each person reads and answers
 * their own; accepting commits the budget and adds the assignment to the organigram.
 */
describe.skipIf(!HAS_TEST_DATABASE)('appointments (nomine), end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let lineId: string;
  const appointments = (extra: Record<string, unknown> = {}) => ({
    lineId,
    userIds: [s.teacher.userId, s.otherTeacher.userId],
    title: 'Coordinatore di classe',
    duties: 'Coordina il consiglio di classe e tiene i rapporti con le famiglie.',
    startsOn: '2026-09-01',
    endsOn: '2027-06-30',
    basis: 'lump_sum',
    lumpSumCents: 30_000,
    respondBy: '2027-06-01',
    assignmentKind: 'referent',
    ...extra,
  });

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
    lineId = await created(
      dsga.client.post(`/compensation/funds/${fundId}/lines`, {
        title: 'Coordinatori di classe',
        basis: 'lump_sum',
        lumpSumCents: 70_000,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets only the principal issue, within the amount of the line', async () => {
    expect(error(await dsga.client.post('/appointments', appointments()))).toEqual([
      403,
      'role_required',
    ]);
    // Three people at 30.000 on a line of 70.000.
    const third = await addMember(s, 'teacher', 'Prof. Verdi');
    expect(
      error(
        await principal.client.post(
          '/appointments',
          appointments({ userIds: [s.teacher.userId, s.otherTeacher.userId, third.userId] }),
        ),
      ),
    ).toEqual([422, 'over_line']);
    expect(
      error(
        await principal.client.post('/appointments', appointments({ assignmentKind: 'site_head' })),
      ),
    ).toEqual([400, 'assignment_needs_place']);
  });

  it('protocols, notifies, and is answered once by its person', async () => {
    const issued = await principal.client.post('/appointments', appointments());
    expect(issued.statusCode).toBe(201);
    const [mine, theirs] = issued.json().ids as string[];
    expect(issued.json().protocolSignatures).toHaveLength(2);

    const queued = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.userId, s.teacher.userId),
          eq(notificationOutbox.kind, 'appointment'),
        ),
      );
    expect(queued.length).toBeGreaterThan(0);

    const list = (await s.teacher.client.get('/appointments/mine')).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: mine, status: 'issued', amountCents: 30_000 });

    // Not someone else's.
    expect(error(await s.teacher.client.post(`/appointments/${theirs}/accept`))).toEqual([
      404,
      'appointment_not_found',
    ]);
    await created(s.teacher.client.post(`/appointments/${mine}/accept`));
    expect(error(await s.teacher.client.post(`/appointments/${mine}/accept`))).toEqual([
      422,
      'already_answered',
    ]);
    expect(
      error(await s.otherTeacher.client.post(`/appointments/${theirs}/decline`, { reason: 'x' })),
    ).toEqual([400, 'validation_failed']);
    await created(
      s.otherTeacher.client.post(`/appointments/${theirs}/decline`, {
        reason: 'Ho già un altro incarico',
      }),
    );

    // Accepted: committed on the budget and in the organigram; declined: free again.
    const budget = (await dsga.client.get(`/compensation?schoolYearId=${s.yearId}`)).json();
    expect(budget.funds[0].lines[0]).toMatchObject({
      promisedCents: 30_000,
      committedCents: 30_000,
    });
    expect(budget.totals.committedCents).toBe(30_000);
    const organigram = (await s.teacher.client.get(`/organigram?schoolYearId=${s.yearId}`)).json();
    expect(
      organigram.assignments.some(
        (a: { userId: string; title: string }) =>
          a.userId === s.teacher.userId && a.title === 'Coordinatore di classe',
      ),
    ).toBe(true);

    // A line with appointments is not cancelled; the revocation also leaves the organigram.
    expect(
      error(await dsga.client.post(`/compensation/lines/${lineId}/cancel`, { reason: 'Errore' })),
    ).toEqual([422, 'line_has_appointments']);
    expect(
      error(await dsga.client.post(`/appointments/${mine}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, 'role_required']);
    await created(principal.client.post(`/appointments/${mine}/cancel`, { reason: 'Trasferito' }));
    const after = (await s.teacher.client.get(`/organigram?schoolYearId=${s.yearId}`)).json();
    expect(after.assignments.some((a: { userId: string }) => a.userId === s.teacher.userId)).toBe(
      false,
    );
    const all = (await dsga.client.get(`/appointments?schoolYearId=${s.yearId}`)).json();
    expect(
      all.map((a: { status: string; cancelled: boolean }) => [a.status, a.cancelled]).sort(),
    ).toEqual([
      ['accepted', true],
      ['declined', false],
    ]);
    expect(error(await s.teacher.client.get(`/appointments?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'role_required',
    ]);
  });
});
