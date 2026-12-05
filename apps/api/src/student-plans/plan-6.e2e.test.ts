import { createDatabase, schools, withTenant } from '@registro/db';
import type { Id } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { sendPlanDeadlineReminders } from '../worker/plan-reminders';

// A reminder N days before a legal deadline of a plan still open (`GET /plan-deadlines`): queued
// for the inclusion referent and for the coordinator of the class, with a NEW notification kind
// `plan_deadline` (added at the end of NOTIFICATION_KINDS), once per deadline. N is a setting of the
// school beside the deadlines (`reminderDays`). The worker calls the same use case every day;
// `POST /plan-deadlines/reminders` runs it on demand for the presidenza.
describe.skipIf(!HAS_TEST_DATABASE)('reminders of the deadlines of the plans (PLAN-6)', () => {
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
    // The PDP deadline a week from now, so it is still open whatever today is (the default,
    // end of November, has passed in December).
    const ahead = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(5, 10);
    const settings = (await principal.client.get('/school/plan-deadlines')).json();
    await created(
      principal.client.post('/school/plan-deadlines', { ...settings, pdpInitial: ahead }),
    );
    const [row] = (await principal.client.get(`/plan-deadlines?schoolYearId=${s.yearId}`)).json();
    // The reminder window covers the open deadline.
    const days = Math.max(1, Math.ceil((Date.parse(row.dueOn) - Date.now()) / 86_400_000) + 1);
    await created(
      principal.client.post('/school/plan-deadlines', {
        ...settings,
        pdpInitial: ahead,
        reminderDays: days,
      }),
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
    // The worker runs the same use case: nothing more for a deadline already recalled.
    const app = createDatabase(APP_URL as string);
    try {
      expect(await sendPlanDeadlineReminders(app.db, { onlySchools: [s.schoolId] })).toMatchObject({
        queued: 0,
      });
    } finally {
      await app.close();
    }
  });

  it('lets the presidenza choose the days and the recipients, or no reminders', async () => {
    const settings = (await principal.client.get('/school/plan-deadlines')).json();
    expect(settings.reminderTo).toEqual(['inclusion_referent', 'coordinator']);
    expect(
      error(
        await principal.client.post('/school/plan-deadlines', {
          ...settings,
          reminderTo: ['family'],
        }),
      )[0],
    ).toBe(400);
    expect(
      error(await referent.client.post('/school/plan-deadlines', { ...settings, reminderDays: 3 })),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post('/school/plan-deadlines', {
        ...settings,
        reminderDays: null,
        reminderTo: ['coordinator', 'principal'],
      }),
    );
    expect((await principal.client.get('/school/plan-deadlines')).json()).toMatchObject({
      reminderDays: null,
      reminderTo: ['coordinator', 'principal'],
    });
    // Saving the deadlines alone keeps the reminder as it is.
    const { reminderDays: _d, reminderTo: _t, ...deadlines } = settings;
    await created(principal.client.post('/school/plan-deadlines', deadlines));
    expect((await principal.client.get('/school/plan-deadlines')).json()).toMatchObject({
      reminderDays: null,
    });
    expect((await principal.client.post('/plan-deadlines/reminders', {})).json()).toEqual({
      deadlines: 0,
      queued: 0,
    });
  });

  it('saves the reminder alone without fixing the deadlines left to the register', async () => {
    const none = {
      peiInitial: null,
      peiInterim: null,
      peiFinal: null,
      pdpInitial: null,
      pfiInitial: null,
      pfiFinal: null,
    };
    await created(principal.client.post('/school/plan-deadlines', none));
    const before = (await principal.client.get('/school/plan-deadlines')).json();
    await created(principal.client.post('/school/plan-deadlines', { reminderDays: 7 }));
    const after = (await principal.client.get('/school/plan-deadlines')).json();
    expect(after).toEqual({ ...before, reminderDays: 7 });
    // The deadlines stay null in the school: the register's default, not a fixed MM-DD.
    const app = createDatabase(APP_URL as string);
    try {
      const [row] = await withTenant(app.db, s.schoolId as Id<'school'>, (tx) =>
        tx
          .select({ pdp: schools.pdpInitialDueOn, pei: schools.peiFinalDueOn })
          .from(schools)
          .where(eq(schools.id, s.schoolId)),
      );
      expect(row).toEqual({ pdp: null, pei: null });
    } finally {
      await app.close();
    }
  });
});
