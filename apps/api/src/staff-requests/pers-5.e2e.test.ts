import { addDays, isoWeekday } from '@registro/domain';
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

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

// TASK PERS-5: togli lo skip e fallo passare.
// The principal delegates, in writing and with dates, the decision of the teachers' requests to
// the vice principal (vicario): proposed table `principal_delegations` (delegate, capability
// `staff_requests.decide_teachers`, from–to, protocol number optional; an act: revoked by
// cancellation) and `POST /principal-delegations`, by the principal only. While a delegation is in
// force the vicario decides like the principal (the response gains `decidedBy`; the audit says «per
// delega»); without one, or outside its dates, 403 `not_your_decision` as today.
// Permission tests that must stay green: apps/api/src/staff-requests/staff-requests.e2e.test.ts
// (`not_your_decision`, `own_request`), apps/api/src/me/staff-roles.e2e.test.ts (capabilities),
// apps/api/src/people/grant-roles.e2e.test.ts (`role_not_grantable`, no self-grant).
describe.skip('personnel desk: the principal delegates to the vicario (PERS-5)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let vicario: { userId: string; client: Client };
  const submit = () =>
    created(
      s.teacher.client.post('/staff-requests', { kind: 'holiday', startsOn: DAY, endsOn: DAY }),
    );
  const decide = (id: string) =>
    vicario.client.post(`/staff-requests/${id}/decide`, { status: 'approved' });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    vicario = await addMember(s, 'vice_principal', 'Prof. Vicario');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('does not let the vicario decide without a delegation', async () => {
    const id = await submit();
    expect(error(await decide(id))).toEqual([403, 'not_your_decision']);
  });

  it('is given by the principal only, with dates', async () => {
    const delegation = {
      delegateId: vicario.userId,
      capability: 'staff_requests.decide_teachers',
      startsOn: addDays(today, -30),
      endsOn: addDays(today, -1),
    };
    expect(error(await vicario.client.post('/principal-delegations', delegation))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.secretary.post('/principal-delegations', delegation))).toEqual([
      403,
      'role_required',
    ]);
    // Expired yesterday: still not the vicario's decision.
    await created(principal.client.post('/principal-delegations', delegation));
    expect(error(await decide(await submit()))).toEqual([403, 'not_your_decision']);
  });

  it('lets the vicario decide while the delegation is in force', async () => {
    await created(
      principal.client.post('/principal-delegations', {
        delegateId: vicario.userId,
        capability: 'staff_requests.decide_teachers',
        startsOn: today,
        endsOn: addDays(today, 60),
      }),
    );
    const id = await submit();
    const decision = await decide(id);
    expect(decision.statusCode).toBe(201);
    const mine = (await s.teacher.client.get('/staff-requests/mine')).json();
    expect(mine.find((r: { id: string }) => r.id === id)).toMatchObject({
      status: 'approved',
      decidedBy: vicario.userId,
    });
  });
});
