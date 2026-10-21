import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { addMember, created, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK PLAN-4: togli lo skip e fallo passare.
// When a version of a plan is approved, the guardians who may act (not those excluded by a court)
// get a notification of a NEW kind, `plan_to_sign` (added at the end of NOTIFICATION_KINDS in
// packages/domain/src/vocabulary.ts and in contracts, never renamed), pointing at the plan: never
// its content. Delivered like the others by the worker.
describe.skip('the family is told of a plan to sign (PLAN-4)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let father: Awaited<ReturnType<typeof addMember>>;
  let plan: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    father = await addMember(s, 'guardian', 'Papà Verdi');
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
    expect(before.some((n: { kind: string }) => n.kind === 'plan_to_sign')).toBe(false);
    await created(
      s.secretary.post(`/student-plans/${plan}/approve`, {
        stage: 'initial',
        decidedOn: '2026-10-01',
      }),
    );
    const mine = (await s.parent.client.get('/me/notifications')).json();
    expect(mine.filter((n: { kind: string }) => n.kind === 'plan_to_sign')).toEqual([
      expect.objectContaining({ targetId: plan, studentId: s.studentId }),
    ]);
    const excluded = (await father.client.get('/me/notifications')).json();
    expect(excluded.some((n: { kind: string }) => n.kind === 'plan_to_sign')).toBe(false);
    // The kind can be turned off like the others.
    const preferences = (await s.parent.client.get('/me/notification-preferences')).json();
    expect(preferences.some((p: { kind: string }) => p.kind === 'plan_to_sign')).toBe(true);
  });
});
