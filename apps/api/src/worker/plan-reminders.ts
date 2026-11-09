import type { Database } from '@registro/db';
import type { Id } from '@registro/domain';
import { sql } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { queuePlanReminders } from '../student-plans/plan-deadlines';

export interface PlanReminderReport {
  schools: number;
  deadlines: number;
  queued: number;
  /** The schools whose round failed: tried again on the next day's round. */
  failed: string[];
}

/**
 * The daily round of the reminders of the plan deadlines (PLAN-6), school by school: the same use
 * case the presidenza runs with `POST /plan-deadlines/reminders`, audited as `system`. Each
 * deadline is recalled once, so a second round the same day queues nothing.
 */
export async function sendPlanDeadlineReminders(
  db: Database,
  options: {
    onlySchools?: readonly string[];
    now?: Date;
    onError?: (schoolId: string, error: unknown) => void;
  } = {},
): Promise<PlanReminderReport> {
  const today = todayInItaly(options.now);
  const report: PlanReminderReport = { schools: 0, deadlines: 0, queued: 0, failed: [] };
  const schools = (
    await db.execute<{ id: string }>(
      sql`select registro_schools_with_running_year(${today}::date) as id`,
    )
  ).rows
    .map((r) => r.id)
    // Tests run beside each other on one database: each limits the worker to its own school.
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  const actions = new SchoolActions(db);
  for (const schoolId of schools) {
    const school = schoolId as Id<'school'>;
    // One school that fails never stops the others: it is tried again the next day.
    try {
      const done = await actions.system(school, (tx) => queuePlanReminders(tx, school, today));
      report.schools += 1;
      report.deadlines += done.deadlines;
      report.queued += done.queued;
    } catch (error) {
      report.failed.push(schoolId);
      options.onError?.(schoolId, error);
    }
  }
  return report;
}
