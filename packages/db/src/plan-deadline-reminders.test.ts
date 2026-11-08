import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { planDeadlineReminders, schools } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('reminders of the plan deadlines (PLAN-6)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const reminder = (school: SeededSchool, dueOn = '2026-11-30') => ({
    id: newId('planDeadlineReminder'),
    schoolId: school.school.id,
    studentId: school.student.id,
    schoolYearId: school.year.id,
    kind: 'pdp' as const,
    stage: 'initial' as const,
    dueOn,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('records a reminder once per deadline, never changed nor deleted', async () => {
    const r = reminder(a);
    expect(await run((tx) => tx.insert(planDeadlineReminders).values(r))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(planDeadlineReminders).values({ ...r, id: newId('planDeadlineReminder') }),
      ),
    ).toMatch(/plan_deadline_reminders_unique/);
    // A deadline the school moved is another date: its own reminder.
    expect(
      await run((tx) => tx.insert(planDeadlineReminders).values(reminder(a, '2026-12-15'))),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(planDeadlineReminders)
          .set({ dueOn: '2026-12-01' })
          .where(eq(planDeadlineReminders.id, r.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(planDeadlineReminders).where(eq(planDeadlineReminders.id, r.id))),
    ).toMatch(/permission denied/);
  });

  it("keeps each school's reminders to itself", async () => {
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(planDeadlineReminders),
    );
    expect(seen).toEqual([]);
    expect(
      await run(
        (tx) =>
          tx.insert(planDeadlineReminders).values({ ...reminder(b), studentId: a.student.id }),
        () => b,
      ),
    ).toMatch(/plan_deadline_reminders_student_fk|row-level security/);
  });

  it('lets the school choose the days and the recipients of the reminder', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ planReminderDays: 7, planReminderTo: ['coordinator', 'principal'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ planReminderDays: 121 }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_plan_reminder_check/);
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ planReminderTo: ['family'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_plan_reminder_check/);
  });
});
