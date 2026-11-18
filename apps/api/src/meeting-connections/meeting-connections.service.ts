import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ConnectionReport,
  ConnectionReportDetail,
  ConnectionReportPreview,
  CreatedResponse,
  ImportConnectionReport,
  PreviewConnectionReport,
} from '@registro/contracts';
import {
  meetingAttendance,
  meetingConnectionEntries,
  meetingConnectionReports,
  type TenantTransaction,
  users,
} from '@registro/db';
import { newId, parseConnectionReport, reconcileConnectionReport } from '@registro/domain';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { meetingOf, requireBodyRole, requireMeetingAccess } from '../bodies/bodies.service';
import { SchoolActions } from '../common/actions';
import { ApiError, conflict, notFound, unprocessable } from '../common/api-errors';
import { lockAct } from '../common/locks';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

@Injectable()
export class MeetingConnectionsService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext, meetingId: string) {
    return this.actions.write(ctx, async (tx) => {
      await requireMeetingAccess(tx, ctx, meetingId, 'read');
      const { body } = await meetingOf(tx, meetingId);
      let canManage = true;
      try {
        await requireBodyRole(tx, ctx, body, 'attendance');
      } catch (error) {
        if (!(error instanceof ApiError) || error.getStatus() !== 403) throw error;
        canManage = false;
      }
      // Do not even load filenames or report metadata for ordinary meeting readers.
      const reports = canManage
        ? (
            await tx
              .select()
              .from(meetingConnectionReports)
              .where(eq(meetingConnectionReports.meetingId, meetingId))
              .orderBy(desc(meetingConnectionReports.createdAt), desc(meetingConnectionReports.id))
          ).map(reportOf)
        : [];
      return {
        result: { canManage, reports },
        record: {
          action: 'body.connection_reports_read',
          targetId: meetingId,
          details: { count: reports.length },
        },
      };
    });
  }

  detail(ctx: SchoolContext, meetingId: string, reportId: string): Promise<ConnectionReportDetail> {
    return this.actions.write(ctx, async (tx) => {
      await requireManager(tx, ctx, meetingId);
      const report = await reportInMeeting(tx, meetingId, reportId);
      const entries = await tx
        .select()
        .from(meetingConnectionEntries)
        .where(
          and(
            eq(meetingConnectionEntries.reportId, reportId),
            eq(meetingConnectionEntries.meetingId, meetingId),
          ),
        )
        .orderBy(asc(meetingConnectionEntries.rowNumber));
      const rows: ConnectionReportDetail['rows'] = entries.map((e) => ({
        row: e.rowNumber,
        email: e.email,
        displayName: e.displayName,
        firstJoinedAt: isoTimestamp(e.firstJoinedAt),
        lastLeftAt: isoTimestamp(e.lastLeftAt),
        durationSeconds: e.durationSeconds,
        attendanceId: e.attendanceId,
        match: e.match,
        duplicate: e.duplicate,
      }));
      // Comparison is with today's roll call, but matches are exclusively the saved snapshot.
      // No join to users here: changing an account email must never rewrite the evidence.
      const attendance = await tx
        .select()
        .from(meetingAttendance)
        .where(eq(meetingAttendance.meetingId, meetingId))
        .orderBy(asc(meetingAttendance.id));
      const attendanceById = new Map(attendance.map((a) => [a.id, a]));
      const byAttendance = new Map<string, ConnectionReportDetail['rows']>();
      for (const row of rows) {
        if (!row.attendanceId) continue;
        const matched = byAttendance.get(row.attendanceId) ?? [];
        matched.push(row);
        byAttendance.set(row.attendanceId, matched);
      }
      const comparison: ConnectionReportDetail['comparison'] = report.comparisonSnapshot.map(
        ({ attendanceId, connection }) => {
          const a = attendanceById.get(attendanceId);
          if (!a)
            throw unprocessable(
              'connection_report_invalid',
              'Un convocato del resoconto non è più disponibile.',
            );
          const matched = byAttendance.get(attendanceId) ?? [];
          const single =
            connection === 'matched' && matched.length === 1 && !matched[0]?.duplicate
              ? matched[0]
              : undefined;
          return {
            attendanceId: a.id,
            displayName: a.displayName,
            present: a.present,
            source: a.source,
            connection,
            firstJoinedAt: single?.firstJoinedAt ?? null,
            lastLeftAt: single?.lastLeftAt ?? null,
            durationSeconds: single?.durationSeconds ?? null,
          };
        },
      );
      return {
        result: { report: reportOf(report), mapping: report.mapping, rows, comparison },
        record: {
          action: 'body.connection_report_read',
          targetId: reportId,
          details: {
            meetingId,
            provider: report.provider,
            sha256: report.sha256,
            count: rows.length,
          },
        },
      };
    });
  }

  preview(
    ctx: SchoolContext,
    meetingId: string,
    input: PreviewConnectionReport,
  ): Promise<ConnectionReportPreview> {
    return this.actions.write(ctx, async (tx) => {
      const { meeting } = await requireManager(tx, ctx, meetingId);
      refuseCancelled(meeting);
      const preview = await previewOf(tx, meetingId, input);
      return {
        result: preview,
        record: {
          action: 'body.connection_report_preview',
          targetId: meetingId,
          details: {
            provider: input.provider,
            sha256: sha256(input.csv),
            count: preview.rows.length,
            errors: preview.errors.length,
          },
        },
      };
    });
  }

  import(
    ctx: SchoolContext,
    meetingId: string,
    input: ImportConnectionReport,
  ): Promise<CreatedResponse> {
    return mapDbErrors(
      this.actions.write(ctx, async (tx) => {
        // Same lock as meeting cancellation: an import cannot slip into a cancelled meeting.
        await lockAct(tx, 'meeting', meetingId);
        const { meeting } = await requireManager(tx, ctx, meetingId);
        refuseCancelled(meeting);
        const preview = await previewOf(tx, meetingId, input);
        if (!preview.canImport)
          throw unprocessable(
            'connection_report_invalid',
            'Il resoconto è vuoto o contiene errori: correggilo prima di importarlo.',
          );
        const fingerprint = sha256(JSON.stringify([input.csv, input.provider, input.mapping]));
        const [existing] = await tx
          .select({ id: meetingConnectionReports.id })
          .from(meetingConnectionReports)
          .where(
            and(
              eq(meetingConnectionReports.meetingId, meetingId),
              eq(meetingConnectionReports.fingerprint, fingerprint),
              isNull(meetingConnectionReports.cancelledAt),
            ),
          );
        if (existing) throw duplicateReport();
        const id = newId('meetingConnectionReport');
        const digest = sha256(input.csv);
        await tx.insert(meetingConnectionReports).values({
          id,
          schoolId: ctx.schoolId,
          meetingId,
          provider: input.provider,
          fileName: input.fileName,
          sha256: digest,
          fingerprint,
          mapping: input.mapping,
          comparisonSnapshot: preview.comparison.map(({ attendanceId, connection }) => ({
            attendanceId,
            connection,
          })),
          createdBy: ctx.userId,
        });
        // Bound query parameters even for a CSV made of many short rows.
        for (let start = 0; start < preview.rows.length; start += 500) {
          await tx.insert(meetingConnectionEntries).values(
            preview.rows.slice(start, start + 500).map((r) => ({
              id: newId('meetingConnectionEntry'),
              schoolId: ctx.schoolId,
              reportId: id,
              meetingId,
              attendanceId: r.attendanceId,
              rowNumber: r.row,
              email: r.email,
              displayName: r.displayName,
              firstJoinedAt: r.firstJoinedAt,
              lastLeftAt: r.lastLeftAt,
              durationSeconds: r.durationSeconds,
              match: r.match,
              duplicate: r.duplicate,
            })),
          );
        }
        return {
          result: { id },
          record: {
            action: 'body.connection_report_import',
            targetId: id,
            details: {
              meetingId,
              provider: input.provider,
              sha256: digest,
              count: preview.rows.length,
              matched: preview.rows.filter((r) => r.match === 'matched').length,
            },
          },
        };
      }),
    );
  }

  cancel(
    ctx: SchoolContext,
    meetingId: string,
    reportId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return mapDbErrors(
      this.actions.write(ctx, async (tx) => {
        await lockAct(tx, 'meeting', meetingId);
        await requireManager(tx, ctx, meetingId);
        const report = await reportInMeeting(tx, meetingId, reportId);
        if (report.cancelledAt)
          throw conflict('connection_report_cancelled', 'Il resoconto è già annullato.');
        await tx
          .update(meetingConnectionReports)
          .set(cancellationBy(ctx, input.reason))
          .where(
            and(
              eq(meetingConnectionReports.id, reportId),
              isNull(meetingConnectionReports.cancelledAt),
            ),
          );
        return {
          result: { id: reportId },
          record: {
            action: 'body.connection_report_cancel',
            targetId: reportId,
            details: { meetingId, provider: report.provider, sha256: report.sha256 },
          },
        };
      }),
    );
  }
}

async function requireManager(tx: TenantTransaction, ctx: SchoolContext, meetingId: string) {
  await requireMeetingAccess(tx, ctx, meetingId, 'read');
  const row = await meetingOf(tx, meetingId);
  await requireBodyRole(tx, ctx, row.body, 'attendance');
  return row;
}

async function reportInMeeting(tx: TenantTransaction, meetingId: string, reportId: string) {
  const [report] = await tx
    .select()
    .from(meetingConnectionReports)
    .where(
      and(
        eq(meetingConnectionReports.id, reportId),
        eq(meetingConnectionReports.meetingId, meetingId),
      ),
    );
  if (!report)
    throw notFound('connection_report_not_found', 'Resoconto inesistente per questa seduta.');
  return report;
}

async function previewOf(
  tx: TenantTransaction,
  meetingId: string,
  input: PreviewConnectionReport,
): Promise<ConnectionReportPreview> {
  const roster = await tx
    .select({
      attendanceId: meetingAttendance.id,
      displayName: meetingAttendance.displayName,
      email: users.email,
      present: meetingAttendance.present,
      source: meetingAttendance.source,
    })
    .from(meetingAttendance)
    .leftJoin(users, eq(users.id, meetingAttendance.userId))
    .where(eq(meetingAttendance.meetingId, meetingId))
    .orderBy(asc(meetingAttendance.id));
  const parsed = parseConnectionReport(input.csv, input.mapping);
  const reconciled = reconcileConnectionReport(parsed.rows, roster);
  return {
    columns: parsed.columns,
    errors: parsed.errors,
    ...reconciled,
    canImport: parsed.errors.length === 0 && parsed.rows.length > 0,
  };
}

function reportOf(row: typeof meetingConnectionReports.$inferSelect): ConnectionReport {
  return {
    id: row.id,
    provider: row.provider,
    fileName: row.fileName,
    sha256: row.sha256,
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    cancellation: cancellationOf(row),
  };
}

function refuseCancelled(meeting: { cancelledAt: Date | null }) {
  if (meeting.cancelledAt)
    throw unprocessable('meeting_cancelled', 'La riunione è stata annullata.');
}

function sha256(value: string) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Keep PostgreSQL's microseconds: passing the evidence through Date would truncate them. */
function isoTimestamp(value: string | null): string | null {
  if (value === null) return null;
  const fraction = /\.(\d+)/.exec(value)?.[1] ?? '';
  return `${new Date(value).toISOString().slice(0, -5)}.${fraction.padEnd(3, '0')}Z`;
}

function duplicateReport() {
  return conflict('connection_report_exists', 'Questo resoconto è già importato per la seduta.');
}

async function mapDbErrors<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : null;
    if (
      cause &&
      typeof cause === 'object' &&
      'code' in cause &&
      cause.code === '23505' &&
      'constraint' in cause &&
      cause.constraint === 'meeting_connection_reports_active_unique'
    )
      throw duplicateReport();
    if (
      cause &&
      typeof cause === 'object' &&
      'code' in cause &&
      typeof cause.code === 'string' &&
      ['22003', '22007', '22008'].includes(cause.code)
    )
      throw unprocessable(
        'connection_report_invalid',
        'Una durata o una data del resoconto non è rappresentabile nel registro.',
      );
    // Other constraint violations retain the API's stable database-error mapping.
    throw error;
  }
}
