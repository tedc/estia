import type { PaperRecord } from '@registro/contracts';
import type { TenantTransaction } from '@registro/db';
import type { PaperRecordCheck } from '@registro/domain';
import { and, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable, PgUpdateSetSource } from 'drizzle-orm/pg-core';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { notFound, unprocessable } from './api-errors';

/**
 * A table of paper records (HYB-1): made with `paperRecordColumns()` of packages/db, so it has
 * these columns by name, plus the column of the act it is about (`target`).
 */
export type PaperRecordTable = PgTable & {
  id: AnyPgColumn;
  createdAt: AnyPgColumn;
  recordedBy: AnyPgColumn;
  cancelledAt: AnyPgColumn;
  cancelledBy: AnyPgColumn;
  cancellationReason: AnyPgColumn;
};

/**
 * A table of paper records and the column that says which act each record is about. When an act
 * is named by two columns (a recipient of a circular, HYB-3), `scope` fixes the other one.
 */
export interface PaperRecords<T extends PaperRecordTable = PaperRecordTable> {
  table: T;
  target: AnyPgColumn;
  scope?: SQL;
}

interface Row {
  id: string;
  target: string;
  createdAt: Date;
  recordedBy: string;
}

const asRecord = (row: Row): PaperRecord => ({
  id: row.id,
  recordedAt: row.createdAt.toISOString(),
  recordedBy: row.recordedBy,
});

/**
 * The standing (not cancelled) paper record of each act of a list, in one query: the lookup
 * answers null for an act without one.
 */
export async function standingPaperRecords(
  tx: TenantTransaction,
  records: PaperRecords,
  targetIds: readonly string[],
): Promise<(targetId: string) => PaperRecord | null> {
  if (targetIds.length === 0) return () => null;
  const { table, target, scope } = records;
  const rows = (await tx
    .select({
      id: table.id,
      target,
      createdAt: table.createdAt,
      recordedBy: table.recordedBy,
    })
    .from(table as PgTable)
    .where(
      and(inArray(target, [...new Set(targetIds)]), isNull(table.cancelledAt), scope),
    )) as Row[];
  const byTarget = new Map(rows.map((r) => [r.target, asRecord(r)]));
  return (targetId) => byTarget.get(targetId) ?? null;
}

/** The standing paper record of one act, or null. */
export async function standingPaperRecord(
  tx: TenantTransaction,
  records: PaperRecords,
  targetId: string,
): Promise<PaperRecord | null> {
  return (await standingPaperRecords(tx, records, [targetId]))(targetId);
}

/**
 * Refuses a paper record with the flow's own messages (`checkPaperRecord` of the domain): every
 * reason is a stable error code, the message says in Italian what to do.
 */
export function requirePaperRecord<R extends string>(
  check: PaperRecordCheck<R>,
  messages: Record<NonNullable<Extract<PaperRecordCheck<R>, { ok: false }>['reason']>, string>,
): void {
  if (!check.ok) throw unprocessable(check.reason, messages[check.reason]);
}

/**
 * Cancels the standing paper record of an act, with a reason: never deleted (the trigger
 * `registro_guard_cancellation` refuses un-cancelling). Answers the id of the record cancelled;
 * without a standing one, 404 with the flow's code and message.
 */
export async function cancelStandingPaperRecord<T extends PaperRecordTable>(
  tx: TenantTransaction,
  ctx: SchoolContext,
  records: PaperRecords<T>,
  targetId: string,
  reason: string,
  missing: { code: string; message: string },
): Promise<string> {
  const standing = await standingPaperRecord(tx, records, targetId);
  if (!standing) throw notFound(missing.code, missing.message);
  await tx
    .update(records.table)
    .set(cancellationBy(ctx, reason) as PgUpdateSetSource<T>)
    .where(eq(records.table.id, standing.id));
  return standing.id;
}
