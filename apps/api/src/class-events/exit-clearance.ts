import type { ExitClearance as ExitClearanceView } from '@registro/contracts';
import {
  attendanceEvents,
  classEvents,
  classExitPaperVistos,
  communicationRecipients,
  communications,
  earlyExitRequests,
  enrollments,
  guardianships,
  standingPermissions,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  awayAtClassExit,
  checkIndividualExit,
  classChangeHour,
  type ExitAway,
  type ExitClearance,
  type ExitClearancePolicy,
  exitClearance,
  familyExitCovers,
  formatClock,
  guardianMay,
  isoWeekday,
} from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { unprocessable } from '../common/api-errors';
import type { PaperRecords } from '../common/paper-records';
import { classExitClearanceOf } from '../school-settings/criteria';
import { classHoursOn } from '../timetable/day-hours';
import { timetableSlotsOf } from './class-changes';

/** The «visto sul diario» of a class's early exit (SUB-10), as paper records of HYB-1. */
export const paperVistosOf = (classEventId: string): PaperRecords<typeof classExitPaperVistos> => ({
  table: classExitPaperVistos,
  target: classExitPaperVistos.studentId,
  scope: eq(classExitPaperVistos.classEventId, classEventId),
});

/**
 * The early exit of the class that day that holds, and the notice the families have now. Every
 * new early exit of the day sends a new notice and withdraws the earlier ones (SUB-8), so the
 * visto that counts is the one of the notice still standing: the exit that holds is the one that
 * carries it, whatever its hour. Without a standing notice (the school did not tell the families
 * from the register): of the standing exits the earliest hour (they build on each other), between
 * equal hours the latest written. Null without one.
 */
export async function currentEarlyExit(tx: TenantTransaction, classGroupId: string, date: string) {
  const rows = await tx
    .select()
    .from(classEvents)
    .where(
      and(
        eq(classEvents.classGroupId, classGroupId),
        eq(classEvents.date, date),
        eq(classEvents.kind, 'early_exit'),
        isNull(classEvents.cancelledAt),
      ),
    );
  if (rows.length === 0) return null;
  const noticeIds = rows.map((r) => r.noticeId).filter((id): id is string => id !== null);
  const standing = new Set(
    noticeIds.length === 0
      ? []
      : (
          await tx
            .select({ id: communications.id })
            .from(communications)
            .where(and(inArray(communications.id, noticeIds), isNull(communications.cancelledAt)))
        ).map((r) => r.id),
  );
  const withNotice = rows.filter((r) => r.noticeId !== null && standing.has(r.noticeId));
  const current =
    withNotice.length > 0
      ? withNotice.reduce((a, b) => (b.createdAt > a.createdAt ? b : a))
      : rows.reduce((a, b) => {
          const fa = a.fromSlot ?? 13;
          const fb = b.fromSlot ?? 13;
          if (fb !== fa) return fb < fa ? b : a;
          return b.createdAt > a.createdAt ? b : a;
        });
  // A withdrawn notice is never the one read: its receipts no longer count.
  const noticeId = current.noticeId && standing.has(current.noticeId) ? current.noticeId : null;
  const leavesAfterSlot = classChangeHour(
    'early_exit',
    rows.map((e) => ({ fromSlot: e.fromSlot ?? 1, toSlot: e.toSlot ?? e.fromSlot ?? 12 })),
    await timetableSlotsOf(tx, classGroupId, date),
  );
  const hours = await classHoursOn(tx, classGroupId, date);
  const hour = hours?.find((h) => h.slot === leavesAfterSlot);
  // Leaving after no hour (0): the class does not come in at all; the start of its first hour.
  const leavesAt = hour
    ? formatClock(hour.end)
    : leavesAfterSlot === 0 && hours?.[0]
      ? formatClock(hours[0].start)
      : null;
  return { event: current, noticeId, leavesAfterSlot, leavesAt };
}

interface StudentClearance {
  studentId: string;
  givenName: string;
  familyName: string;
  clearance: ExitClearance;
  /** Not at school when the class leaves: absent that day, or already gone. */
  away: ExitAway | null;
  guardianName: string | null;
  paperVisto: { id: string; recordedAt: string; recordedBy: string } | null;
}

/**
 * Who may leave with the class at its early exit, student by student (the students enrolled that
 * day, or only `onlyStudentIds`): the receipts of the standing notice of that exit by the
 * student's guardians (never of other notices, nor of a withdrawn one), the «visto sul diario», the
 * family's own exit of that day, and whether the student is at school at all.
 */
export async function clearancesOf(
  tx: TenantTransaction,
  exit: {
    event: typeof classEvents.$inferSelect;
    noticeId: string | null;
    leavesAt: string | null;
  },
  policy: ExitClearancePolicy,
  onlyStudentIds?: readonly string[],
): Promise<StudentClearance[]> {
  const { event, noticeId } = exit;
  const date = event.date;
  const enrolled = await tx
    .select({
      id: students.id,
      givenName: students.givenName,
      familyName: students.familyName,
      birthDate: students.birthDate,
    })
    .from(enrollments)
    .innerJoin(students, eq(students.id, enrollments.studentId))
    .where(
      and(
        eq(enrollments.classGroupId, event.classGroupId),
        lte(enrollments.startsOn, date),
        or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
        onlyStudentIds ? inArray(enrollments.studentId, [...onlyStudentIds]) : undefined,
      ),
    );
  if (enrolled.length === 0) return [];
  const ids = [...new Set(enrolled.map((s) => s.id))];
  const links = await tx
    .select({ g: guardianships, name: users.displayName })
    .from(guardianships)
    .innerJoin(users, eq(users.id, guardianships.userId))
    .where(inArray(guardianships.studentId, ids));
  const guardianIds = [...new Set(links.map((l) => l.g.userId))];
  const reads =
    noticeId && guardianIds.length > 0
      ? await tx
          .select({
            userId: communicationRecipients.userId,
            readAt: communicationRecipients.readAt,
          })
          .from(communicationRecipients)
          .where(
            and(
              eq(communicationRecipients.communicationId, noticeId),
              inArray(communicationRecipients.userId, guardianIds),
            ),
          )
      : [];
  const readAt = new Map(reads.map((r) => [r.userId, r.readAt?.toISOString() ?? null]));
  const vistos = await tx
    .select()
    .from(classExitPaperVistos)
    .where(
      and(
        eq(classExitPaperVistos.classEventId, event.id),
        inArray(classExitPaperVistos.studentId, ids),
        isNull(classExitPaperVistos.cancelledAt),
      ),
    );
  const vistoOf = new Map(vistos.map((v) => [v.studentId, v]));
  const asked = await familyExitsOn(tx, ids, date, exit.leavesAt);
  const attendance = await tx
    .select({ studentId: attendanceEvents.studentId, kind: attendanceEvents.kind })
    .from(attendanceEvents)
    .where(
      and(
        inArray(attendanceEvents.studentId, ids),
        eq(attendanceEvents.date, date),
        isNull(attendanceEvents.cancelledAt),
      ),
    );
  return enrolled.map((s) => {
    const own = links.filter((l) => l.g.studentId === s.id);
    const paper = vistoOf.get(s.id);
    const clearance = exitClearance(
      {
        birthDate: s.birthDate,
        day: date,
        receipts: own.map((l) => ({
          guardianId: l.g.userId,
          // The authority over a minor leaving: never a guardian excluded by a court.
          mayAct: guardianMay('delegate', {
            accessDenied: l.g.accessDenied,
            canJustify: l.g.canJustify,
            receivesCommunications: l.g.receivesCommunications,
            studentIsAdult: false,
          }),
          readAt: readAt.get(l.g.userId) ?? null,
        })),
        paperVisto: paper ? { recordedAt: paper.createdAt.toISOString() } : null,
        familyRequest: asked.has(s.id),
      },
      policy,
    );
    const guardian =
      clearance.status === 'may_leave' && clearance.guardianId
        ? (own.find((l) => l.g.userId === clearance.guardianId)?.name ?? null)
        : null;
    return {
      studentId: s.id,
      givenName: s.givenName,
      familyName: s.familyName,
      clearance,
      away: awayAtClassExit(attendance.filter((a) => a.studentId === s.id)),
      guardianName: guardian,
      paperVisto: paper
        ? { id: paper.id, recordedAt: paper.createdAt.toISOString(), recordedBy: paper.recordedBy }
        : null,
    };
  });
}

/**
 * The students whose family already asked them out that day by the class's exit time: a request
 * of the day not refused nor withdrawn, by a guardian who may still act, or a standing permission of that weekday. Without the
 * class's time nothing is compared, so nothing counts.
 */
async function familyExitsOn(
  tx: TenantTransaction,
  studentIds: readonly string[],
  date: string,
  leavesAt: string | null,
): Promise<Set<string>> {
  const result = new Set<string>();
  if (leavesAt === null) return result;
  const requests = await tx
    .select()
    .from(earlyExitRequests)
    .where(
      and(
        inArray(earlyExitRequests.studentId, [...studentIds]),
        eq(earlyExitRequests.date, date),
        isNull(earlyExitRequests.cancelledAt),
      ),
    );
  // Who asked must still act for the student: a guardian excluded by a court after asking does
  // not count. A request still waiting counts: the family asked, and the register accepts it when
  // the exit is recorded (HYB-5).
  const askers = requests.length
    ? await tx
        .select({ studentId: guardianships.studentId, userId: guardianships.userId })
        .from(guardianships)
        .where(
          and(
            inArray(guardianships.studentId, [...studentIds]),
            inArray(
              guardianships.userId,
              requests.map((r) => r.requestedBy),
            ),
            eq(guardianships.accessDenied, false),
          ),
        )
    : [];
  const mayAsk = new Set(askers.map((a) => `${a.studentId}:${a.userId}`));
  for (const r of requests)
    if (
      r.decision !== 'refused' &&
      mayAsk.has(`${r.studentId}:${r.requestedBy}`) &&
      familyExitCovers(r.clockTime, leavesAt)
    )
      result.add(r.studentId);
  const permissions = await tx
    .select()
    .from(standingPermissions)
    .where(
      and(
        inArray(standingPermissions.studentId, [...studentIds]),
        eq(standingPermissions.kind, 'early_exit'),
        lte(standingPermissions.startsOn, date),
        gte(standingPermissions.endsOn, date),
        isNull(standingPermissions.cancelledAt),
      ),
    );
  const weekday = isoWeekday(date);
  for (const p of permissions)
    if (p.weekdays.includes(weekday) && familyExitCovers(p.clockTime, leavesAt))
      result.add(p.studentId);
  return result;
}

/** The clearance of the class's early exit of a day, for `GET classes/:id/early-exit-clearance`. */
export async function exitClearanceView(
  tx: TenantTransaction,
  classGroupId: string,
  date: string,
): Promise<ExitClearanceView> {
  const policy = await classExitClearanceOf(tx);
  const base = { requireVisto: policy.requireVisto, vistoChannel: policy.vistoChannel };
  const exit = await currentEarlyExit(tx, classGroupId, date);
  if (!exit)
    return {
      classEventId: null,
      leavesAfterSlot: null,
      leavesAt: null,
      noticeId: null,
      ...base,
      students: [],
    };
  const rows = await clearancesOf(tx, exit, policy);
  return {
    classEventId: exit.event.id,
    leavesAfterSlot: exit.leavesAfterSlot,
    leavesAt: exit.leavesAt,
    noticeId: exit.noticeId,
    ...base,
    students: rows
      .map((r) => ({
        studentId: r.studentId,
        givenName: r.givenName,
        familyName: r.familyName,
        status: r.clearance.status,
        reason: r.clearance.reason,
        away: r.away,
        guardianName: r.guardianName,
        vistoAt: r.clearance.status === 'may_leave' ? (r.clearance.at ?? null) : null,
        paperVisto: r.paperVisto,
      }))
      .sort(
        (a, b) =>
          a.familyName.localeCompare(b.familyName, 'it') ||
          a.givenName.localeCompare(b.givenName, 'it'),
      ),
  };
}

/**
 * The early exit of one student on a day the class leaves early (SUB-10): a minor without
 * clearance does not leave with the class, unless the exit itself is the family's. Refused with
 * `exit_clearance_missing`, or recorded with that warning, as the school chose. Null = nothing to
 * say (no early exit of the class, an exit before it, a student who may leave).
 */
export async function individualExitWarning(
  tx: TenantTransaction,
  input: {
    studentId: string;
    classGroupId: string;
    date: string;
    clockTime: string | null;
    byFamily: boolean;
  },
): Promise<'exit_clearance_missing' | null> {
  const exit = await currentEarlyExit(tx, input.classGroupId, input.date);
  if (!exit) return null;
  const policy = await classExitClearanceOf(tx);
  const [row] = await clearancesOf(tx, exit, policy, [input.studentId]);
  if (!row) return null;
  const check = checkIndividualExit({
    clearance: row.clearance,
    byFamily: input.byFamily,
    exitClock: input.clockTime,
    classExitClock: exit.leavesAt,
    withoutVisto: policy.withoutVisto,
  });
  if (!check.ok)
    throw unprocessable(
      check.reason,
      'La classe esce prima, ma per questo studente minorenne manca il visto della famiglia: resta a scuola, vigilato. Registra il visto sul diario, se c’è.',
    );
  return check.warning ?? null;
}
