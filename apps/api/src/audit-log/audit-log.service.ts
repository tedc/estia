import { Injectable } from '@nestjs/common';
import type {
  AccessLogPage,
  AccessLogQuery,
  AuditLogPage,
  AuditLogQuery,
} from '@registro/contracts';
import { accessLog, auditLog, users } from '@registro/db';
import { and, desc, eq, lt, or, type SQL, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';

/**
 * The register of actions and the sign-in events, for who answers for the school's data
 * (SEC-11). Read only: `registro_app` has no grant to change either table. Every consultation,
 * and every refused one, is itself a row of `audit_log`, with the filters used.
 */
@Injectable()
export class AuditLogService {
  constructor(private readonly actions: SchoolActions) {}

  auditLog(ctx: SchoolContext, query: AuditLogQuery): Promise<AuditLogPage> {
    const filters = filtersOf(query, ['studentId', 'actorId', 'action', 'from', 'to']);
    const refusal = { action: 'audit_log.read_refused', targetId: null, details: { filters } };
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      requireAuditReader(ctx);
      const after = query.cursor ? decodeCursor(query.cursor) : null;
      const studentOf = sql<string | null>`${auditLog.details} ->> 'studentId'`;
      const rows = await tx
        .select({ row: auditLog, actorName: users.displayName, studentOf })
        .from(auditLog)
        .leftJoin(users, eq(users.id, auditLog.actorId))
        .where(
          and(
            query.studentId
              ? or(eq(auditLog.targetId, query.studentId), sql`${studentOf} = ${query.studentId}`)
              : undefined,
            query.actorId ? eq(auditLog.actorId, query.actorId) : undefined,
            // starts_with, not LIKE: `_` in an action name is a letter, not a wildcard.
            query.action ? sql`starts_with(${auditLog.action}, ${query.action})` : undefined,
            ...period(auditLog.occurredAt, query),
            after ? before(auditLog.occurredAt, auditLog.id, after) : undefined,
          ),
        )
        .orderBy(desc(milliseconds(auditLog.occurredAt)), desc(auditLog.id))
        .limit(query.limit + 1);
      const page = rows.slice(0, query.limit);
      const last = page.at(-1);
      const result: AuditLogPage = {
        items: page.map(({ row, actorName, studentOf: student }) => ({
          id: row.id,
          occurredAt: row.occurredAt.toISOString(),
          actorKind: row.actorKind,
          actorId: row.actorId,
          actorName: actorName ?? null,
          action: row.action,
          targetId: row.targetId,
          studentId: student ?? (row.targetId?.startsWith('stu_') ? row.targetId : null) ?? null,
          details: (row.details ?? {}) as Record<string, unknown>,
        })),
        nextCursor:
          rows.length > query.limit && last ? encodeCursor(last.row.occurredAt, last.row.id) : null,
      };
      return {
        result,
        record: {
          action: 'audit_log.read',
          targetId: query.studentId ?? null,
          details: { filters, count: page.length, ...studentDetail(query.studentId) },
        },
      };
    });
  }

  accessLog(ctx: SchoolContext, query: AccessLogQuery): Promise<AccessLogPage> {
    const filters = filtersOf(query, ['userId', 'event', 'from', 'to']);
    const refusal = { action: 'access_log.read_refused', targetId: null, details: { filters } };
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      requireAuditReader(ctx);
      const after = query.cursor ? decodeCursor(query.cursor) : null;
      // RLS shows only the events of people with a membership in this school.
      const rows = await tx
        .select({ row: accessLog, userName: users.displayName })
        .from(accessLog)
        .leftJoin(users, eq(users.id, accessLog.userId))
        .where(
          and(
            query.userId ? eq(accessLog.userId, query.userId) : undefined,
            query.event ? eq(accessLog.event, query.event) : undefined,
            ...period(accessLog.occurredAt, query),
            after ? before(accessLog.occurredAt, accessLog.id, after) : undefined,
          ),
        )
        .orderBy(desc(milliseconds(accessLog.occurredAt)), desc(accessLog.id))
        .limit(query.limit + 1);
      const page = rows.slice(0, query.limit);
      const last = page.at(-1);
      const result: AccessLogPage = {
        items: page.map(({ row, userName }) => ({
          id: row.id,
          occurredAt: row.occurredAt.toISOString(),
          userId: row.userId,
          userName: userName ?? null,
          event: row.event,
          method: row.method,
          ipAddress: row.ipAddress,
        })),
        nextCursor:
          rows.length > query.limit && last ? encodeCursor(last.row.occurredAt, last.row.id) : null,
      };
      return {
        result,
        record: {
          action: 'access_log.read',
          targetId: query.userId ?? null,
          details: { filters, count: page.length },
        },
      };
    });
  }
}

function requireAuditReader(ctx: SchoolContext): void {
  if (!hasCapability(ctx, 'audit.read'))
    throw forbidden('role_required', 'Il registro delle azioni è riservato alla presidenza.');
}

/** The filters as given, for the audit row: ids, prefixes and dates, nothing else. */
function filtersOf<Q extends object>(
  query: Q,
  keys: readonly (keyof Q)[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) if (query[key] !== undefined) out[String(key)] = query[key];
  return out;
}

const studentDetail = (studentId: string | undefined) => (studentId ? { studentId } : {});

/** School days are Italian calendar days: from midnight in Rome to the next midnight. */
function period(column: PgColumn, query: { from?: string; to?: string }): SQL[] {
  const out: SQL[] = [];
  if (query.from)
    out.push(sql`${column} >= (${query.from}::date)::timestamp AT TIME ZONE 'Europe/Rome'`);
  if (query.to)
    out.push(sql`${column} < (${query.to}::date + 1)::timestamp AT TIME ZONE 'Europe/Rome'`);
  return out;
}

// Postgres keeps microseconds, the cursor milliseconds: compare at the cursor's precision.
const milliseconds = (column: PgColumn) => sql`date_trunc('milliseconds', ${column})`;

function before(at: PgColumn, id: PgColumn, after: { at: Date; id: string }): SQL | undefined {
  return or(
    sql`${milliseconds(at)} < ${after.at.toISOString()}::timestamptz`,
    and(sql`${milliseconds(at)} = ${after.at.toISOString()}::timestamptz`, lt(id, after.id)),
  );
}

function encodeCursor(at: Date, id: string): string {
  return Buffer.from(`${at.toISOString()}|${id}`).toString('base64url');
}

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const at = new Date(iso ?? '');
  if (!id || Number.isNaN(at.getTime()))
    throw badRequest('invalid_cursor', 'Cursore non valido: riparti dalla prima pagina.');
  return { at, id };
}
