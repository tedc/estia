import type {
  EarlyExitRequest,
  FamilyPaperSignature,
  StandingPermissionRequest,
} from '@registro/contracts';
import {
  earlyExitRequests,
  standingPermissionRequests,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  type ActChannel,
  type ActWhere,
  checkEarlyExitUse,
  checkFamilyActChannel,
  checkFamilyRequest,
  formatClock,
  type GuardianArea,
  isAdult,
  mayDecideEarlyExit,
  parseClock,
  requestState,
} from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import {
  classOfStudent,
  hasAnyRole,
  PRESIDENZA_ROLES,
  relationToStudent,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardianMayAct } from '../common/guardians';
import { cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { familyActPolicyOf } from '../school-settings/criteria';

/** What each act of the family is called in the messages. */
const ACT_NAMES = {
  pickupDelegation: 'le deleghe al ritiro',
  standingPermission: 'le richieste di permesso permanente',
  earlyExit: 'le richieste di uscita anticipata',
} as const;

/**
 * Refuses an act of the family where the school does not take it (HYB-5): in the register when
 * it uses only paper, on paper when it uses only the register. Stable codes, Italian messages.
 */
export function requireFamilyChannel(
  channel: ActChannel,
  where: ActWhere,
  act: keyof typeof ACT_NAMES,
): void {
  const check = checkFamilyActChannel(channel, where);
  if (check.ok) return;
  throw unprocessable(
    check.reason,
    check.reason === 'register_not_used'
      ? `La scuola raccoglie ${ACT_NAMES[act]} solo sul modulo di carta: stampalo, firmalo e consegnalo a scuola.`
      : `La scuola raccoglie ${ACT_NAMES[act]} solo nel registro: la famiglia lo fa con il suo accesso.`,
  );
}

/** Checks the dates of a request of the family (`checkFamilyRequest` of the domain). */
export function requireRequestDates(date: string, signedOn: string | null): void {
  const check = checkFamilyRequest({ date, today: todayInItaly(), signedOn });
  if (check.ok) return;
  throw unprocessable(
    check.reason,
    check.reason === 'date_past'
      ? 'La richiesta è per oggi o per un giorno che deve ancora venire.'
      : check.reason === 'signed_in_future'
        ? 'La data scritta sul modulo non può essere nel futuro.'
        : 'Il modulo è firmato dopo il giorno a cui si riferisce.',
  );
}

/**
 * Who signed a paper form (HYB-5): a guardian who may act for the student in `area` on the day
 * written on it; for a request (not a delegation) also the student, if of age that day.
 */
export async function requireSigner(
  tx: TenantTransaction,
  studentId: string,
  paper: FamilyPaperSignature,
  area: GuardianArea,
): Promise<void> {
  if (await guardianMayAct(tx, paper.signedBy, studentId, area, paper.signedOn)) return;
  if (area !== 'delegate') {
    const [student] = await tx
      .select({ userId: students.userId, birthDate: students.birthDate })
      .from(students)
      .where(eq(students.id, studentId));
    if (student?.userId === paper.signedBy && isAdult(student.birthDate, paper.signedOn)) return;
  }
  throw unprocessable(
    'signer_not_guardian',
    area === 'delegate'
      ? 'Chi ha firmato il modulo deve essere un genitore o tutore dello studente minorenne.'
      : 'Chi ha firmato il modulo deve essere un genitore o tutore dello studente, o lo studente maggiorenne.',
  );
}

/**
 * Who asks in the register for the student (HYB-5): a guardian who may justify, or the student of
 * age. The same people who justify the absences.
 */
export async function requireRequester(
  tx: TenantTransaction,
  ctx: SchoolContext,
  studentId: string,
): Promise<void> {
  const today = todayInItaly();
  const relation = await relationToStudent(tx, ctx, studentId, today);
  if (
    relation === 'guardian' &&
    (await guardianMayAct(tx, ctx.userId, studentId, 'justify', today))
  )
    return;
  if (relation === 'self') {
    const [student] = await tx
      .select({ birthDate: students.birthDate })
      .from(students)
      .where(eq(students.id, studentId));
    if (student && isAdult(student.birthDate, today)) return;
  }
  throw forbidden(
    'may_not_request',
    'Lo chiede un genitore o tutore dello studente, o lo studente maggiorenne.',
  );
}

/**
 * Whether the person may accept or refuse the early exit of that student on that day: the
 * presidenza always, the teachers of the class that day if the school says so.
 */
export async function requireEarlyExitDecider(
  tx: TenantTransaction,
  ctx: SchoolContext,
  request: { studentId: string; date: string },
): Promise<void> {
  const { earlyExitDeciders } = await familyActPolicyOf(tx);
  const classGroupId = await classOfStudent(tx, request.studentId, request.date);
  const teaches =
    hasAnyRole(ctx, ['teacher', 'class_coordinator']) &&
    classGroupId !== null &&
    (await teachesClass(tx, ctx.userId, classGroupId, request.date));
  if (
    mayDecideEarlyExit(earlyExitDeciders, {
      presidenza: hasAnyRole(ctx, PRESIDENZA_ROLES),
      teachesClass: teaches,
    })
  )
    return;
  throw forbidden(
    'may_not_decide',
    earlyExitDeciders === 'presidenza'
      ? 'Le uscite anticipate chieste dalla famiglia le decide la presidenza.'
      : 'Le decidono i docenti della classe in quel giorno e la presidenza.',
  );
}

/**
 * An early exit recorded under a request of the family (HYB-5): the request must be of that
 * student and day, not withdrawn nor refused; a waiting one is accepted here, in the same act, by
 * who may decide it. Answers who asked: the exit is authorised as `guardian_request` by them.
 */
export async function applyEarlyExitRequest(
  tx: TenantTransaction,
  ctx: SchoolContext,
  requestId: string,
  exit: { studentId: string; date: string; kind: string },
): Promise<{ requestedBy: string; clockTime: string }> {
  const [row] = await tx
    .select()
    .from(earlyExitRequests)
    .where(eq(earlyExitRequests.id, requestId));
  if (!row) throw notFound('early_exit_request_not_found', 'Richiesta di uscita inesistente.');
  const check = checkEarlyExitUse(
    {
      studentId: row.studentId,
      date: row.date,
      cancelled: row.cancelledAt !== null,
      decision: row.decision,
    },
    exit,
  );
  if (!check.ok)
    throw unprocessable(
      check.reason,
      check.reason === 'request_not_for_exit'
        ? 'La richiesta è di un altro studente o di un altro giorno, o non è un’uscita anticipata.'
        : check.reason === 'request_refused'
          ? 'La richiesta di uscita è stata rifiutata.'
          : 'La richiesta di uscita è stata ritirata.',
    );
  if (check.accept) {
    await requireEarlyExitDecider(tx, ctx, row);
    const updated = await tx
      .update(earlyExitRequests)
      .set({ decision: 'granted', decidedBy: ctx.userId, decidedAt: new Date() })
      .where(
        and(
          eq(earlyExitRequests.id, row.id),
          isNull(earlyExitRequests.decision),
          isNull(earlyExitRequests.cancelledAt),
        ),
      )
      .returning({ id: earlyExitRequests.id });
    // Another decision or a withdrawal came first: the exit is not recorded under it.
    if (updated.length === 0)
      throw unprocessable(
        'already_decided',
        'La richiesta di uscita è stata decisa o ritirata nel frattempo.',
      );
  }
  return { requestedBy: row.requestedBy, clockTime: clockOf(row.clockTime) };
}

const clockOf = (stored: string) => formatClock(parseClock(stored) as number);

type PermissionRequestRow = typeof standingPermissionRequests.$inferSelect;
type ExitRequestRow = typeof earlyExitRequests.$inferSelect;

function requestFields(r: PermissionRequestRow | ExitRequestRow) {
  return {
    id: r.id,
    studentId: r.studentId,
    requestedBy: r.requestedBy,
    where: r.signedOn === null ? 'register' : 'paper',
    recordedBy: r.recordedBy,
    createdAt: r.createdAt.toISOString(),
    signedOn: r.signedOn,
    state: requestState({ cancelled: r.cancelledAt !== null, decision: r.decision }),
    decision:
      r.decision && r.decidedBy && r.decidedAt
        ? {
            decision: r.decision,
            by: r.decidedBy,
            at: r.decidedAt.toISOString(),
            note: r.decisionNote,
          }
        : null,
    cancellation: cancellationOf(r),
  };
}

export function toPermissionRequest(r: PermissionRequestRow): StandingPermissionRequest {
  return {
    ...requestFields(r),
    kind: r.kind,
    weekdays: r.weekdays,
    clockTime: clockOf(r.clockTime),
    startsOn: r.startsOn,
    endsOn: r.endsOn,
    reason: r.reason,
    standingPermissionId: r.standingPermissionId,
  };
}

export function toExitRequest(
  r: ExitRequestRow,
  attendanceEventId: string | null,
): EarlyExitRequest {
  return {
    ...requestFields(r),
    date: r.date,
    clockTime: clockOf(r.clockTime),
    note: r.note,
    attendanceEventId,
  };
}
