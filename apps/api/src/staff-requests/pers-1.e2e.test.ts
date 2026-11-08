import { addDays, isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

type Member = { userId: string; client: Client };

// The personnel desk notifies: who decides when a request is submitted, the applicant when it is
// decided. A notification kind `staff_request`, queued with `notify()` inside the same
// transaction. The notification carries the request id only: never the kind of the request (it can
// reveal health or a strike), so neither the row nor the e-mail text says it.
// A notification is one row per channel (push and e-mail, by default): the spec looks at the
// push rows only, so one request is one row.
describe.skipIf(!HAS_TEST_DATABASE)('personnel desk: notifications (PERS-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;
  let vicario: Member;
  const ids: Record<string, string> = {};
  const notifications = async (client: Client) =>
    (await client.get('/me/notifications'))
      .json()
      .filter(
        (n: { kind: string; channel: string }) =>
          n.kind === 'staff_request' && n.channel === 'push',
      );
  const targets = async (who: Member) =>
    (await notifications(who.client)).map((n: { targetId: string }) => n.targetId);
  const holiday = (who: Member, on: string) =>
    created(who.client.post('/staff-requests', { kind: 'holiday', startsOn: on, endsOn: on }));
  const deciders = (body: Record<string, unknown>) =>
    created(
      principal.client.post('/school/staff-decider-settings', {
        ata: 'dsga',
        teachers: 'principal',
        dsgaRoles: [
          'secretary',
          'admin_assistant_students',
          'admin_assistant_staff',
          'technical_assistant',
          'school_assistant',
        ],
        ...body,
      }),
    );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    vicario = await addMember(s, 'vice_principal', 'Prof. Vicario');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('notifies who decides at submission, without the kind', async () => {
    ids.request = await holiday(s.teacher, DAY);
    const queued = await notifications(principal.client);
    expect(queued).toMatchObject([{ kind: 'staff_request', targetId: ids.request }]);
    expect(JSON.stringify(queued)).not.toMatch(/holiday|ferie/i);
    // Not the applicant, not someone else, not the vicario who does not decide it.
    expect(await notifications(s.teacher.client)).toEqual([]);
    expect(await notifications(s.otherTeacher.client)).toEqual([]);
    expect(await notifications(vicario.client)).toEqual([]);
  });

  it('notifies the applicant at the decision', async () => {
    await created(
      principal.client.post(`/staff-requests/${ids.request}/decide`, { status: 'approved' }),
    );
    const queued = await notifications(s.teacher.client);
    expect(queued).toMatchObject([{ kind: 'staff_request', targetId: ids.request }]);
    expect(JSON.stringify(queued)).not.toMatch(/holiday|ferie|approved/i);
    // Who decided is not told of his own decision.
    expect(await notifications(principal.client)).toHaveLength(1);
  });

  it('tells the vicario of a delegated request, the principal only if the school wants', async () => {
    await deciders({ teachers: 'deputy' });
    const delegated = await holiday(s.otherTeacher, DAY);
    expect(await targets(vicario)).toEqual([delegated]);
    expect(await targets(principal)).not.toContain(delegated);

    await deciders({ teachers: 'deputy', principalToldOfDelegated: true });
    expect((await s.teacher.client.get('/school/staff-decider-settings')).json()).toMatchObject({
      principalToldOfDelegated: true,
    });
    const told = await holiday(s.otherTeacher, addDays(DAY, 1));
    expect(await targets(principal)).toContain(told);
    expect(await targets(vicario)).toContain(told);
    await deciders({ principalToldOfDelegated: false });
  });

  it('tells the holder of a dated delegation in force too (PERS-5)', async () => {
    const before = await holiday(s.otherTeacher, addDays(DAY, 7));
    expect(await targets(vicario)).not.toContain(before);
    await created(
      principal.client.post('/principal-delegations', {
        delegateId: vicario.userId,
        capability: 'staff_requests.decide_teachers',
        startsOn: today,
        endsOn: addDays(today, 30),
      }),
    );
    const during = await holiday(s.otherTeacher, addDays(DAY, 14));
    expect(await targets(vicario)).toContain(during);
    expect(await targets(principal)).toContain(during);
  });
});
