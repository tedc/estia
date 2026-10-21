import { addDays, isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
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

// TASK PERS-1: togli lo skip e fallo passare.
// The personnel desk notifies: who decides when a request is submitted, the applicant when it is
// decided. A new notification kind `staff_request` (added at the end of NOTIFICATION_KINDS in
// packages/domain/src/vocabulary.ts and contracts), queued with `notify()` inside the same
// transaction. The notification carries the request id only: never the kind of the request (it can
// reveal health or a strike), so neither the row nor the e-mail text says it.
describe.skip('personnel desk: notifications (PERS-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const notifications = async (client: Client) =>
    (await client.get('/me/notifications'))
      .json()
      .filter((n: { kind: string }) => n.kind === 'staff_request');

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('notifies who decides at submission, without the kind', async () => {
    ids.request = await created(
      s.teacher.client.post('/staff-requests', { kind: 'holiday', startsOn: DAY, endsOn: DAY }),
    );
    const queued = await notifications(principal.client);
    expect(queued).toMatchObject([{ kind: 'staff_request', targetId: ids.request }]);
    expect(JSON.stringify(queued)).not.toMatch(/holiday|ferie/i);
    // Not the applicant, not someone else.
    expect(await notifications(s.teacher.client)).toEqual([]);
    expect(await notifications(s.otherTeacher.client)).toEqual([]);
  });

  it('notifies the applicant at the decision', async () => {
    await created(
      principal.client.post(`/staff-requests/${ids.request}/decide`, { status: 'approved' }),
    );
    const queued = await notifications(s.teacher.client);
    expect(queued).toMatchObject([{ kind: 'staff_request', targetId: ids.request }]);
    expect(JSON.stringify(queued)).not.toMatch(/holiday|ferie|approved/i);
  });
});
