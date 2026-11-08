import { Injectable } from '@nestjs/common';
import type { ExtraHoursQuery, ExtraHoursReport, ExtraHoursRow } from '@registro/contracts';
import {
  hourBankEntries,
  lessonSignatures,
  lessons,
  substitutions,
  supportCourses,
  supportSessions,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  type ExtraHourItem,
  extraHoursByMonth,
  lastDayOfMonth,
  monthsBetween,
  toCsv,
} from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, type SQL } from 'drizzle-orm';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { extraHoursRulesOf } from '../school-settings/criteria';

/** Two school years: enough for a year's settlement and the one before. */
const MAX_MONTHS = 24;

/**
 * Ore eccedenti e attività aggiuntive (PERS-14): for each teacher and month, what the register
 * already knows, so that nobody types it again. Signed substitutions not done to recover owed
 * minutes, and the meetings of the support courses the school counts (`school.extra_hours`).
 * Annulled acts never count. The office of the personnel reads everyone; a teacher their own.
 */
@Injectable()
export class ExtraHoursService {
  constructor(private readonly actions: SchoolActions) {}

  report(ctx: SchoolContext, query: ExtraHoursQuery): Promise<ExtraHoursReport> {
    const userId = hasCapability(ctx, 'staff.admin') ? query.userId : (query.userId ?? ctx.userId);
    if (userId !== ctx.userId && !hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'Le ore eccedenti le vedono la segreteria e la persona.');
    const months = monthsBetween(query.from, query.to);
    if (months.length === 0)
      throw badRequest('dates_out_of_order', 'Il mese finale non può precedere quello iniziale.');
    if (months.length > MAX_MONTHS)
      throw badRequest('range_too_long', `Al più ${MAX_MONTHS} mesi alla volta.`);
    const from = `${query.from}-01`;
    const to = lastDayOfMonth(query.to);
    return this.actions.read(ctx, async (tx) => {
      const rules = await extraHoursRulesOf(tx);
      const items = [
        ...(await substitutionItems(tx, from, to, userId)),
        ...(await supportItems(tx, from, to, userId)),
      ];
      const totals = extraHoursByMonth(items, rules);
      const names = await namesOf(
        tx,
        totals.map((t) => t.teacherId),
      );
      const rows: ExtraHoursRow[] = totals
        .map(({ teacherId, ...t }) => ({
          userId: teacherId,
          displayName: names.get(teacherId) ?? teacherId,
          ...t,
        }))
        .sort(
          (a, b) =>
            a.displayName.localeCompare(b.displayName, 'it') || a.month.localeCompare(b.month),
        );
      return {
        from: query.from,
        to: query.to,
        rules: { supportKinds: [...rules.supportKinds], substitutionUnit: rules.substitutionUnit },
        rows,
      };
    });
  }
}

/** Every substitution of the range, with the facts the rules need: signed, recovered, annulled. */
async function substitutionItems(
  tx: TenantTransaction,
  from: string,
  to: string,
  userId: string | undefined,
): Promise<ExtraHourItem[]> {
  const where: SQL[] = [gte(substitutions.date, from), lte(substitutions.date, to)];
  if (userId) where.push(eq(substitutions.substituteId, userId));
  const rows = await tx
    .select()
    .from(substitutions)
    .where(and(...where));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  // A signature counts while neither it nor its lesson is annulled.
  const signed = await tx
    .select({ substitutionId: lessonSignatures.substitutionId, minutes: lessons.durationMinutes })
    .from(lessonSignatures)
    .innerJoin(lessons, eq(lessons.id, lessonSignatures.lessonId))
    .where(
      and(
        inArray(lessonSignatures.substitutionId, ids),
        isNull(lessonSignatures.cancelledAt),
        isNull(lessons.cancelledAt),
      ),
    );
  const minutesBySubstitution = new Map(signed.map((s) => [s.substitutionId, s.minutes]));
  const recovered = await tx
    .select({ substitutionId: hourBankEntries.substitutionId })
    .from(hourBankEntries)
    .where(
      and(
        inArray(hourBankEntries.substitutionId, ids),
        eq(hourBankEntries.kind, 'recovered'),
        isNull(hourBankEntries.cancelledAt),
      ),
    );
  const recoveredIds = new Set(recovered.map((r) => r.substitutionId));
  return rows.map((r) => ({
    source: 'substitution',
    teacherId: r.substituteId,
    date: r.date,
    minutes: minutesBySubstitution.get(r.id) ?? 0,
    signed: minutesBySubstitution.has(r.id),
    recovered: recoveredIds.has(r.id),
    anticipation: r.kind === 'anticipation',
    cancelled: r.cancelledAt !== null,
  }));
}

/** Every meeting of a support course in the range, held by the course's teacher. */
async function supportItems(
  tx: TenantTransaction,
  from: string,
  to: string,
  userId: string | undefined,
): Promise<ExtraHourItem[]> {
  const where: SQL[] = [gte(supportSessions.date, from), lte(supportSessions.date, to)];
  if (userId) where.push(eq(supportCourses.teacherId, userId));
  const rows = await tx
    .select({ session: supportSessions, course: supportCourses })
    .from(supportSessions)
    .innerJoin(supportCourses, eq(supportCourses.id, supportSessions.courseId))
    .where(and(...where));
  return rows.map(({ session, course }) => ({
    source: 'support',
    teacherId: course.teacherId,
    date: session.date,
    minutes: session.durationMinutes,
    kind: course.kind,
    cancelled: session.cancelledAt !== null || course.cancelledAt !== null,
  }));
}

async function namesOf(tx: TenantTransaction, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await tx
    .select({ id: users.id, name: users.displayName })
    .from(users)
    .where(inArray(users.id, [...new Set(ids)]));
  return new Map(rows.map((r) => [r.id, r.name]));
}

const hours = (minutes: number) => (minutes / 60).toFixed(2).replace('.', ',');

/** The extra hours as CSV (semicolons, hours with a decimal comma), for a spreadsheet. */
export function extraHoursCsv(report: ExtraHoursReport): string {
  return toCsv([
    [
      'Persona',
      'Mese',
      'Supplenze',
      'Ore di supplenza',
      'Ore di corsi di recupero',
      'Ore di sportello',
      'Ore di potenziamento',
      'Totale ore',
    ],
    ...report.rows.map((r) => [
      r.displayName,
      r.month,
      r.substitutions,
      hours(r.substitutionMinutes),
      hours(r.supportMinutes.recovery_course),
      hours(r.supportMinutes.help_desk),
      hours(r.supportMinutes.enrichment),
      hours(r.totalMinutes),
    ]),
  ]);
}
