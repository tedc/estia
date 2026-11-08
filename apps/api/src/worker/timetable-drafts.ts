import { type Database, timetableDrafts, withTenant } from '@registro/db';
import { type Id, type SolverInput, solveTimetable } from '@registro/domain';
import { and, eq, lt, sql } from 'drizzle-orm';

export interface DraftReport {
  done: number;
  failed: number;
  /** Drafts left running by a worker that stopped, put back in the queue. */
  requeued: number;
}

/**
 * A draft takes seconds (5 000 000 moves ≈ 30 s for 20 classes): one still running after this
 * long was left by a worker that stopped, and goes back in the queue (ORA-4).
 */
export const STALE_DRAFT_MS = 10 * 60 * 1000;

/**
 * Generates the timetable drafts waiting in the queue (ORA-3), school by school inside
 * `withTenant()`. A draft is taken with `FOR UPDATE SKIP LOCKED` and marked running in a short
 * transaction, generated outside it (seconds of work, no lock held), then written in another.
 */
export async function generateQueuedDrafts(
  db: Database,
  options: {
    onlySchools?: readonly string[];
    limit?: number;
    staleAfterMs?: number;
    now?: Date;
  } = {},
): Promise<DraftReport> {
  const report: DraftReport = { done: 0, failed: 0, requeued: 0 };
  const startedBefore = new Date(
    (options.now ?? new Date()).getTime() - (options.staleAfterMs ?? STALE_DRAFT_MS),
  );
  const stale = (
    await db.execute<{ id: string }>(
      sql`select registro_schools_with_stale_timetable_drafts(${startedBefore.toISOString()}::timestamptz) as id`,
    )
  ).rows
    .map((r) => r.id)
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  for (const schoolId of stale) {
    const back = await withTenant(db, schoolId as Id<'school'>, (tx) =>
      tx
        .update(timetableDrafts)
        .set({ status: 'queued', startedAt: null })
        .where(
          and(eq(timetableDrafts.status, 'running'), lt(timetableDrafts.startedAt, startedBefore)),
        )
        .returning({ id: timetableDrafts.id }),
    );
    report.requeued += back.length;
  }
  const schools = (
    await db.execute<{ id: string }>(
      sql`select registro_schools_with_queued_timetable_drafts() as id`,
    )
  ).rows
    .map((r) => r.id)
    // Tests run beside each other on one database: each limits the worker to its own school.
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  let left = options.limit ?? 5;
  for (const schoolId of schools) {
    while (left > 0) {
      const tenant = schoolId as Id<'school'>;
      const draft = await withTenant(db, tenant, async (tx) => {
        const [row] = await tx
          .select({ id: timetableDrafts.id, input: timetableDrafts.input })
          .from(timetableDrafts)
          .where(eq(timetableDrafts.status, 'queued'))
          .orderBy(timetableDrafts.createdAt)
          .limit(1)
          .for('update', { skipLocked: true });
        if (!row) return null;
        await tx
          .update(timetableDrafts)
          .set({ status: 'running', startedAt: new Date() })
          .where(eq(timetableDrafts.id, row.id));
        return row;
      });
      if (!draft) break;
      left -= 1;
      let outcome: { status: 'done' | 'failed'; result: unknown; error: string | null };
      try {
        outcome = {
          status: 'done',
          result: solveTimetable(draft.input as SolverInput),
          error: null,
        };
      } catch (error) {
        outcome = {
          status: 'failed',
          result: null,
          error: error instanceof Error ? error.message : String(error),
        };
      }
      await withTenant(db, tenant, (tx) =>
        tx
          .update(timetableDrafts)
          .set({ ...outcome, finishedAt: new Date() })
          .where(and(eq(timetableDrafts.id, draft.id), eq(timetableDrafts.status, 'running'))),
      );
      report[outcome.status] += 1;
    }
  }
  return report;
}
