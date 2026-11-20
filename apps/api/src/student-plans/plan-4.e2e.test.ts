import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// When a version of a plan is approved, the guardians who may act (not those excluded by a court)
// get a notification of a NEW kind, `plan_to_sign` (added at the end of NOTIFICATION_KINDS in
// packages/domain/src/vocabulary.ts and in contracts, never renamed), pointing at the plan: never
// its content. Delivered like the others by the worker. A notification is one row per channel:
// the checks look at the push rows. Which kinds of plan are notified is the school's choice
// (`/school/plan-sign-notice-settings`, all three at first).
const toSign = (list: { kind: string; channel: string; targetId: string }[]) =>
  list.filter((n) => n.kind === 'plan_to_sign' && n.channel === 'push');

describe.skipIf(!HAS_TEST_DATABASE)('the family is told of a plan to sign (PLAN-4)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let father: Awaited<ReturnType<typeof addMember>>;
  // The council approves a PDP: its coordinator or the presidenza, never the secretariat (SEC-7).
  let principal: Awaited<ReturnType<typeof addMember>>;
  let plan: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    father = await addMember(s, 'guardian', 'Papà Verdi');
    principal = await addMember(s, 'principal', 'Dirigente');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    plan = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pdp',
        schoolYearId: s.yearId,
        sections: {},
        measures: [{ kind: 'compensatory', text: 'Mappe concettuali' }],
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('notifies the guardians not excluded at the approval, with the plan only', async () => {
    const before = (await s.parent.client.get('/me/notifications')).json();
    expect(toSign(before)).toEqual([]);
    await created(
      principal.client.post(`/student-plans/${plan}/approve`, {
        stage: 'initial',
        decidedOn: '2026-10-01',
      }),
    );
    const mine = (await s.parent.client.get('/me/notifications')).json();
    expect(toSign(mine)).toEqual([
      expect.objectContaining({ targetId: plan, studentId: s.studentId }),
    ]);
    const excluded = (await father.client.get('/me/notifications')).json();
    expect(toSign(excluded)).toEqual([]);
    expect(JSON.stringify(mine)).not.toMatch(/pdp|Mappe/);
    // The kind can be turned off like the others.
    const preferences = (await s.parent.client.get('/me/notification-preferences')).json();
    expect(preferences.some((p: { kind: string }) => p.kind === 'plan_to_sign')).toBe(true);
  });

  it('tells nobody of a kind the school left out, changed by the presidenza only', async () => {
    const path = '/school/plan-sign-notice-settings';
    expect((await s.teacher.client.get(path)).json()).toEqual({
      kinds: ['pei', 'pdp', 'pfi', 'pfp'],
    });
    const principal = await addMember(s, 'principal', 'Dirigente');
    expect(error(await s.teacher.client.post(path, { kinds: ['pei'] }))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await principal.client.post(path, { kinds: ['pei', 'pei'] }))[0]).toBe(400);
    await created(principal.client.post(path, { kinds: ['pfi', 'pei'] }));
    expect((await s.teacher.client.get(path)).json()).toEqual({ kinds: ['pei', 'pfi'] });
    const second = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pdp',
        schoolYearId: s.yearId,
        sections: {},
        measures: [{ kind: 'compensatory', text: 'Calcolatrice' }],
      }),
    );
    await created(
      principal.client.post(`/student-plans/${second}/approve`, {
        stage: 'interim_review',
        decidedOn: '2026-10-02',
      }),
    );
    const mine = (await s.parent.client.get('/me/notifications')).json();
    expect(toSign(mine).map((n) => n.targetId)).toEqual([plan]);
    await created(principal.client.post(path, { kinds: ['pei', 'pdp', 'pfi'] }));
  });
});
