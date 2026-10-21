import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK PLAN-6: togli lo skip e fallo passare.
// A reminder N days before a legal deadline of a plan still open (`GET /plan-deadlines`): queued
// for the inclusion referent and for the coordinator of the class, with a NEW notification kind
// `plan_deadline` (added at the end of NOTIFICATION_KINDS), once per deadline. N is a setting of the
// school beside the deadlines (`reminderDays`). The worker calls the same use case every day;
// `POST /plan-deadlines/reminders` runs it on demand for the presidenza.
describe.skip('reminders of the deadlines of the plans (PLAN-6)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  let referent: Awaited<ReturnType<typeof addMember>>;
  let coordinator: Awaited<ReturnType<typeof addMember>>;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    referent = await addMember(s, 'inclusion_referent', 'Referente inclusione');
    coordinator = await addMember(s, 'teacher', 'Prof. Gialli');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: coordinator.userId }),
    );
    // A PDP not yet approved: its initial deadline is open.
    await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pdp',
        schoolYearId: s.yearId,
        sections: {},
        measures: [],
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('queues a reminder for the referent and the coordinator, once', async () => {
    const [row] = (await principal.client.get(`/plan-deadlines?schoolYearId=${s.yearId}`)).json();
    // The reminder window covers the open deadline, whatever today is.
    const days = Math.max(1, Math.ceil((Date.parse(row.dueOn) - Date.now()) / 86_400_000) + 1);
    const settings = (await principal.client.get('/school/plan-deadlines')).json();
    await created(
      principal.client.post('/school/plan-deadlines', { ...settings, reminderDays: days }),
    );
    expect(error(await s.teacher.client.post('/plan-deadlines/reminders', {}))).toEqual([
      403,
      'role_required',
    ]);
    const first = await principal.client.post('/plan-deadlines/reminders', {});
    expect(first.json()).toMatchObject({ queued: 2 });
    for (const person of [referent, coordinator]) {
      const mine = (await person.client.get('/me/notifications')).json();
      expect(mine.filter((n: { kind: string }) => n.kind === 'plan_deadline')).toHaveLength(1);
    }
    // Never to the family, never twice.
    const family = (await s.parent.client.get('/me/notifications')).json();
    expect(family.some((n: { kind: string }) => n.kind === 'plan_deadline')).toBe(false);
    expect((await principal.client.post('/plan-deadlines/reminders', {})).json()).toMatchObject({
      queued: 0,
    });
  });
});
