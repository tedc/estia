import { Injectable } from '@nestjs/common';
import type {
  AttendanceSheet,
  CancelRequest,
  CollegialSignatures,
  CreatedResponse,
  RecordPaperSignature,
  SignCollegialAct,
} from '@registro/contracts';
import {
  classGroups,
  collegialBodies,
  meetingAttendance,
  meetingMinutes,
  meetingMinutesPaperSignatures,
  meetingMinutesSignatures,
  scrutinies,
  scrutinyBoardPaperSignatures,
  scrutinyBoardSignatures,
  scrutinyMinutes,
  scrutinyMinutesPaperSignatures,
  scrutinyMinutesSignatures,
  type TenantTransaction,
  teachings,
  users,
} from '@registro/db';
import {
  type ActChannel,
  attendanceSourceOf,
  type BodyMemberRole,
  boardSlots,
  bodyRoleMay,
  type CollegialSignerRole,
  checkPaperRecord,
  checkRegisterSignature,
  checkSelfAttendance,
  type GivenSignature,
  minutesSlots,
  newId,
  type SignatureSlot,
  signaturesProgress,
  slotSignature,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import {
  meetingOf,
  membersOf,
  requireBodyRole,
  requireMeetingAccess,
} from '../bodies/bodies.service';
import {
  hasAnyRole,
  isClassCoordinator,
  PRESIDENZA_ROLES,
  requireClassTeacherAccess,
  requireCouncilChair,
  requireCouncilPaperRecorder,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { lockAct } from '../common/locks';
import {
  cancelStandingPaperRecord,
  type PaperRecords,
  requirePaperRecord,
  standingPaperRecord,
} from '../common/paper-records';
import type { SchoolContext } from '../school-context/school-context';
import { collegialSignaturePolicyOfSchool } from '../school-settings/criteria';

const MEETING_PAPER: PaperRecords<typeof meetingMinutesPaperSignatures> = {
  table: meetingMinutesPaperSignatures,
  target: meetingMinutesPaperSignatures.minutesId,
};
const SCRUTINY_PAPER: PaperRecords<typeof scrutinyMinutesPaperSignatures> = {
  table: scrutinyMinutesPaperSignatures,
  target: scrutinyMinutesPaperSignatures.minutesId,
};
const BOARD_PAPER: PaperRecords<typeof scrutinyBoardPaperSignatures> = {
  table: scrutinyBoardPaperSignatures,
  target: scrutinyBoardPaperSignatures.scrutinyId,
};

const SIGN_REFUSALS = {
  register_not_used: 'La scuola firma questo atto solo su carta: lo registra la segreteria.',
  teachers_do_not_sign: 'La scuola fa firmare il tabellone solo a presidente e segretario.',
  already_signed: 'Hai già firmato questo atto.',
  role_taken: 'Questa firma c’è già: ognuno firma una volta sola.',
  meeting_cancelled: 'La riunione è stata annullata.',
  minutes_not_latest: 'Si firma l’ultima versione del verbale.',
  scrutiny_open: 'Il tabellone si firma a scrutinio chiuso.',
} as const;

const PAPER_REFUSALS = {
  paper_not_used: 'La scuola firma questo atto solo nel registro.',
  already_marked:
    'La firma su carta è già registrata: se è sbagliata, annullala con il motivo e registrala di nuovo.',
  meeting_cancelled: 'La riunione è stata annullata.',
  minutes_not_latest: 'Si registra la firma dell’ultima versione del verbale.',
  scrutiny_open: 'Il tabellone si firma a scrutinio chiuso.',
} as const;

const SELF_REFUSALS = {
  register_not_used: 'La scuola prende le presenze solo dal foglio firmato all’ingresso.',
  meeting_cancelled: 'La riunione è stata annullata.',
  minutes_approved: 'Il verbale è chiuso: le presenze non cambiano più.',
  not_meeting_day: 'Ti segni presente il giorno della riunione.',
  already_recorded: 'La tua presenza è già registrata: per correggerla, chiedi al segretario.',
} as const;

const NO_PAPER = {
  code: 'paper_signature_not_found',
  message: 'Non c’è una firma su carta registrata da annullare.',
};

interface Given extends GivenSignature {
  displayName: string;
}

/** The register signatures of an act, with the signers' names, in the order they were given. */
async function givenOf(
  tx: TenantTransaction,
  rows: { userId: string; role: string; createdAt: Date }[],
): Promise<Given[]> {
  const ids = [...new Set(rows.map((r) => r.userId))];
  const names = ids.length
    ? await tx
        .select({ id: users.id, displayName: users.displayName })
        .from(users)
        .where(inArray(users.id, ids))
    : [];
  return rows.map((r) => ({
    userId: r.userId,
    role: r.role as CollegialSignerRole,
    signedAt: r.createdAt.toISOString(),
    displayName: names.find((n) => n.id === r.userId)?.displayName ?? '',
  }));
}

/** The view of an act's signatures under the school's choice. */
function viewOf(
  channel: ActChannel,
  slots: readonly SignatureSlot[],
  given: readonly Given[],
  paper: { id: string; recordedAt: string; recordedBy: string; signedOn: string } | null,
): CollegialSignatures {
  return {
    channel,
    progress: signaturesProgress(slots, given, paper?.recordedAt ?? null, channel),
    slots: slots.map((slot) => {
      const g = slotSignature(slot, given) as Given | null;
      return {
        role: slot.role,
        userId: slot.userId,
        displayName: slot.displayName,
        signature: g
          ? { userId: g.userId, displayName: g.displayName, signedAt: g.signedAt }
          : null,
      };
    }),
    paper,
  };
}

/** The standing paper record of an act with the date written on the sheet. */
async function paperOf(
  tx: TenantTransaction,
  records: typeof MEETING_PAPER | typeof SCRUTINY_PAPER | typeof BOARD_PAPER,
  targetId: string,
) {
  const standing = await standingPaperRecord(tx, records as PaperRecords, targetId);
  if (!standing) return null;
  const [row] = await tx
    .select({ signedOn: records.table.signedOn })
    .from(records.table)
    .where(eq(records.table.id, standing.id));
  return { ...standing, signedOn: row?.signedOn ?? '' };
}

/**
 * Collegial bodies and scrutini between paper and register (HYB-7): the attendance taken with a
 * tap or from the signed sheet; the minutes of meetings and scrutini and the tabellone signed in
 * the register by chair, secretary (and teachers), or «firmato su carta» recorded by the office.
 * The first signature, in one way or the other, closes the minutes as an approval does.
 */
@Injectable()
export class CollegialSignaturesService {
  constructor(private readonly actions: SchoolActions) {}

  // --- Attendance ---------------------------------------------------------------------------

  attendanceSheet(ctx: SchoolContext, meetingId: string): Promise<AttendanceSheet> {
    return this.actions.read(ctx, async (tx) => {
      await requireMeetingAccess(tx, ctx, meetingId, 'read');
      const { meeting } = await meetingOf(tx, meetingId);
      const policy = await collegialSignaturePolicyOfSchool(tx);
      const rows = await tx
        .select()
        .from(meetingAttendance)
        .where(eq(meetingAttendance.meetingId, meetingId))
        .orderBy(asc(meetingAttendance.displayName));
      const mine = rows.find((r) => r.userId === ctx.userId) ?? null;
      const check = checkSelfAttendance({
        channel: policy.attendance,
        cancelled: meeting.cancelledAt !== null,
        minutesClosed: await minutesClosed(tx, meetingId),
        today: todayInItaly(),
        meetingDay: todayInItaly(meeting.scheduledAt),
        recorded: mine?.present != null,
      });
      return {
        channel: policy.attendance,
        rows: rows.map((r) => ({
          attendanceId: r.id,
          userId: r.userId,
          displayName: r.displayName,
          role: r.role,
          present: r.present,
          justified: r.justified,
          source: attendanceSourceOf(r.source),
          recordedAt: r.recordedAt?.toISOString() ?? null,
        })),
        mine: mine?.id ?? null,
        selfMark: mine
          ? { ok: check.ok, reason: check.ok ? null : check.reason }
          : { ok: false, reason: 'not_convened' },
      };
    });
  }

  /** A convened member marks themselves present with a tap, on the day of the meeting. */
  markSelfPresent(ctx: SchoolContext, meetingId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'meeting', meetingId);
      const { meeting } = await meetingOf(tx, meetingId);
      const [mine] = await tx
        .select()
        .from(meetingAttendance)
        .where(
          and(eq(meetingAttendance.meetingId, meetingId), eq(meetingAttendance.userId, ctx.userId)),
        );
      if (!mine) throw forbidden('not_convened', 'Non sei tra i convocati di questa riunione.');
      const policy = await collegialSignaturePolicyOfSchool(tx);
      const check = checkSelfAttendance({
        channel: policy.attendance,
        cancelled: meeting.cancelledAt !== null,
        minutesClosed: await minutesClosed(tx, meetingId),
        today: todayInItaly(),
        meetingDay: todayInItaly(meeting.scheduledAt),
        recorded: mine.present !== null,
      });
      if (!check.ok) throw unprocessable(check.reason, SELF_REFUSALS[check.reason]);
      await tx
        .update(meetingAttendance)
        .set({
          present: true,
          justified: false,
          source: 'self',
          recordedBy: ctx.userId,
          recordedAt: new Date(),
        })
        .where(eq(meetingAttendance.id, mine.id));
      return {
        result: { id: mine.id },
        record: {
          action: 'body.attendance_self',
          targetId: meetingId,
          details: { attendanceId: mine.id },
        },
      };
    });
  }

  // --- Minutes of a meeting -----------------------------------------------------------------

  meetingMinutesSignatures(
    ctx: SchoolContext,
    meetingId: string,
    version: number,
  ): Promise<CollegialSignatures> {
    return this.actions.read(ctx, async (tx) => {
      await requireMeetingAccess(tx, ctx, meetingId, 'read');
      const { row } = await this.meetingMinutesOf(tx, meetingId, version);
      return this.meetingMinutesView(tx, meetingId, row.id);
    });
  }

  signMeetingMinutes(
    ctx: SchoolContext,
    meetingId: string,
    version: number,
    input: SignCollegialAct,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'meeting', meetingId);
      const { body, meeting } = await meetingOf(tx, meetingId);
      const { row, latest } = await this.meetingMinutesOf(tx, meetingId, version);
      if (input.role === 'teacher')
        throw badRequest('role_not_for_act', 'Il verbale lo firmano presidente e segretario.');
      if (input.role === 'chair') await requireMeetingChairSigner(tx, ctx, body);
      else await requireMeetingSecretary(tx, ctx, meetingId);
      const policy = await collegialSignaturePolicyOfSchool(tx);
      const given = await tx
        .select()
        .from(meetingMinutesSignatures)
        .where(eq(meetingMinutesSignatures.minutesId, row.id));
      const check = checkRegisterSignature({
        channel: policy.minutes,
        role: input.role,
        userId: ctx.userId,
        given: await givenOf(tx, given),
        refusal: meeting.cancelledAt
          ? ('meeting_cancelled' as const)
          : !latest
            ? ('minutes_not_latest' as const)
            : null,
      });
      if (!check.ok) throw unprocessable(check.reason, SIGN_REFUSALS[check.reason]);
      const id = newId('meetingMinutesSignature');
      await tx.insert(meetingMinutesSignatures).values({
        id,
        schoolId: ctx.schoolId,
        minutesId: row.id,
        userId: ctx.userId,
        role: input.role,
      });
      // Signing closes the minutes, as an approval does.
      if (!row.approvedAt)
        await tx
          .update(meetingMinutes)
          .set({ approvedAt: new Date(), approvedBy: ctx.userId })
          .where(eq(meetingMinutes.id, row.id));
      return {
        result: { id },
        record: {
          action: 'body.minutes_sign',
          targetId: row.id,
          details: { meetingId, version, role: input.role, approved: !row.approvedAt },
        },
      };
    });
  }

  recordMeetingMinutesPaper(
    ctx: SchoolContext,
    meetingId: string,
    version: number,
    input: RecordPaperSignature,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'meeting', meetingId);
      const { body, meeting } = await meetingOf(tx, meetingId);
      await requireBodyRole(tx, ctx, body, 'minutes');
      const { row, latest } = await this.meetingMinutesOf(tx, meetingId, version);
      const policy = await collegialSignaturePolicyOfSchool(tx);
      requirePaperRecord(
        checkPaperRecord(policy.minutes, {
          marked: (await standingPaperRecord(tx, MEETING_PAPER, row.id)) !== null,
          refusal: meeting.cancelledAt
            ? ('meeting_cancelled' as const)
            : !latest
              ? ('minutes_not_latest' as const)
              : null,
        }),
        PAPER_REFUSALS,
      );
      const id = newId('meetingMinutesPaperSignature');
      await tx.insert(meetingMinutesPaperSignatures).values({
        id,
        schoolId: ctx.schoolId,
        minutesId: row.id,
        signedOn: input.signedOn,
        recordedBy: ctx.userId,
      });
      if (!row.approvedAt)
        await tx
          .update(meetingMinutes)
          .set({ approvedAt: new Date(), approvedBy: ctx.userId })
          .where(eq(meetingMinutes.id, row.id));
      return {
        result: { id },
        record: {
          action: 'body.minutes_paper_signature',
          targetId: row.id,
          details: { meetingId, version, paperSignatureId: id, signedOn: input.signedOn },
        },
      };
    });
  }

  /** Cancels a wrong «firmato su carta», with a reason. The minutes stay closed. */
  cancelMeetingMinutesPaper(
    ctx: SchoolContext,
    meetingId: string,
    version: number,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const { body } = await meetingOf(tx, meetingId);
      await requireBodyRole(tx, ctx, body, 'minutes');
      const { row } = await this.meetingMinutesOf(tx, meetingId, version);
      const id = await cancelStandingPaperRecord(
        tx,
        ctx,
        MEETING_PAPER,
        row.id,
        input.reason,
        NO_PAPER,
      );
      return {
        result: { id },
        record: {
          action: 'body.minutes_paper_signature_cancel',
          targetId: row.id,
          details: { meetingId, version, paperSignatureId: id, reason: input.reason },
        },
      };
    });
  }

  // --- Minutes of a scrutinio ---------------------------------------------------------------

  scrutinyMinutesSignatures(
    ctx: SchoolContext,
    scrutinyId: string,
    version: number,
  ): Promise<CollegialSignatures> {
    return this.actions.read(ctx, async (tx) => {
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      await requireClassTeacherAccess(tx, ctx, scrutiny.classGroupId, todayInItaly());
      const { row } = await scrutinyMinutesOf(tx, scrutinyId, version);
      return this.scrutinyMinutesView(tx, scrutiny, row.id);
    });
  }

  signScrutinyMinutes(
    ctx: SchoolContext,
    scrutinyId: string,
    version: number,
    input: SignCollegialAct,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'scrutiny_minutes', scrutinyId);
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      const { row, latest } = await scrutinyMinutesOf(tx, scrutinyId, version);
      if (input.role === 'teacher')
        throw badRequest('role_not_for_act', 'Il verbale lo firmano presidente e segretario.');
      await requireCouncilRole(tx, ctx, scrutiny, input.role);
      const policy = await collegialSignaturePolicyOfSchool(tx);
      const given = await tx
        .select()
        .from(scrutinyMinutesSignatures)
        .where(eq(scrutinyMinutesSignatures.minutesId, row.id));
      const check = checkRegisterSignature({
        channel: policy.minutes,
        role: input.role,
        userId: ctx.userId,
        given: await givenOf(tx, given),
        refusal: !latest ? ('minutes_not_latest' as const) : null,
      });
      if (!check.ok) throw unprocessable(check.reason, SIGN_REFUSALS[check.reason]);
      const id = newId('scrutinyMinutesSignature');
      await tx.insert(scrutinyMinutesSignatures).values({
        id,
        schoolId: ctx.schoolId,
        minutesId: row.id,
        userId: ctx.userId,
        role: input.role,
      });
      if (!row.approvedAt)
        await tx
          .update(scrutinyMinutes)
          .set({ approvedAt: new Date(), approvedBy: ctx.userId })
          .where(eq(scrutinyMinutes.id, row.id));
      return {
        result: { id },
        record: {
          action: 'scrutiny.minutes_sign',
          targetId: row.id,
          details: { scrutinyId, version, role: input.role, approved: !row.approvedAt },
        },
      };
    });
  }

  recordScrutinyMinutesPaper(
    ctx: SchoolContext,
    scrutinyId: string,
    version: number,
    input: RecordPaperSignature,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'scrutiny_minutes', scrutinyId);
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      await requireCouncilPaperRecorder(tx, ctx, scrutiny.classGroupId);
      const { row, latest } = await scrutinyMinutesOf(tx, scrutinyId, version);
      const policy = await collegialSignaturePolicyOfSchool(tx);
      requirePaperRecord(
        checkPaperRecord(policy.minutes, {
          marked: (await standingPaperRecord(tx, SCRUTINY_PAPER, row.id)) !== null,
          refusal: !latest ? ('minutes_not_latest' as const) : null,
        }),
        PAPER_REFUSALS,
      );
      const id = newId('scrutinyMinutesPaperSignature');
      await tx.insert(scrutinyMinutesPaperSignatures).values({
        id,
        schoolId: ctx.schoolId,
        minutesId: row.id,
        signedOn: input.signedOn,
        recordedBy: ctx.userId,
      });
      if (!row.approvedAt)
        await tx
          .update(scrutinyMinutes)
          .set({ approvedAt: new Date(), approvedBy: ctx.userId })
          .where(eq(scrutinyMinutes.id, row.id));
      return {
        result: { id },
        record: {
          action: 'scrutiny.minutes_paper_signature',
          targetId: row.id,
          details: { scrutinyId, version, paperSignatureId: id, signedOn: input.signedOn },
        },
      };
    });
  }

  cancelScrutinyMinutesPaper(
    ctx: SchoolContext,
    scrutinyId: string,
    version: number,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      await requireCouncilPaperRecorder(tx, ctx, scrutiny.classGroupId);
      const { row } = await scrutinyMinutesOf(tx, scrutinyId, version);
      const id = await cancelStandingPaperRecord(
        tx,
        ctx,
        SCRUTINY_PAPER,
        row.id,
        input.reason,
        NO_PAPER,
      );
      return {
        result: { id },
        record: {
          action: 'scrutiny.minutes_paper_signature_cancel',
          targetId: row.id,
          details: { scrutinyId, version, paperSignatureId: id, reason: input.reason },
        },
      };
    });
  }

  // --- Tabellone ----------------------------------------------------------------------------

  boardSignatures(ctx: SchoolContext, scrutinyId: string): Promise<CollegialSignatures> {
    return this.actions.read(ctx, async (tx) => {
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      await requireClassTeacherAccess(tx, ctx, scrutiny.classGroupId, todayInItaly());
      return this.boardView(tx, scrutiny);
    });
  }

  signBoard(
    ctx: SchoolContext,
    scrutinyId: string,
    input: SignCollegialAct,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'scrutiny_board', scrutinyId);
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      await requireCouncilRole(tx, ctx, scrutiny, input.role);
      const policy = await collegialSignaturePolicyOfSchool(tx);
      const given = await tx
        .select()
        .from(scrutinyBoardSignatures)
        .where(eq(scrutinyBoardSignatures.scrutinyId, scrutinyId));
      const check = checkRegisterSignature({
        channel: policy.board,
        role: input.role,
        userId: ctx.userId,
        given: await givenOf(tx, given),
        refusal: scrutiny.closedAt ? null : ('scrutiny_open' as const),
        teachersSign: policy.boardTeachersSign,
      });
      if (!check.ok) throw unprocessable(check.reason, SIGN_REFUSALS[check.reason]);
      const id = newId('scrutinyBoardSignature');
      await tx.insert(scrutinyBoardSignatures).values({
        id,
        schoolId: ctx.schoolId,
        scrutinyId,
        userId: ctx.userId,
        role: input.role,
      });
      return {
        result: { id },
        record: {
          action: 'scrutiny.board_sign',
          targetId: scrutinyId,
          details: { role: input.role },
        },
      };
    });
  }

  recordBoardPaper(
    ctx: SchoolContext,
    scrutinyId: string,
    input: RecordPaperSignature,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'scrutiny_board', scrutinyId);
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      await requireCouncilPaperRecorder(tx, ctx, scrutiny.classGroupId);
      const policy = await collegialSignaturePolicyOfSchool(tx);
      requirePaperRecord(
        checkPaperRecord(policy.board, {
          marked: (await standingPaperRecord(tx, BOARD_PAPER, scrutinyId)) !== null,
          refusal: scrutiny.closedAt ? null : ('scrutiny_open' as const),
        }),
        PAPER_REFUSALS,
      );
      const id = newId('scrutinyBoardPaperSignature');
      await tx.insert(scrutinyBoardPaperSignatures).values({
        id,
        schoolId: ctx.schoolId,
        scrutinyId,
        signedOn: input.signedOn,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'scrutiny.board_paper_signature',
          targetId: scrutinyId,
          details: { paperSignatureId: id, signedOn: input.signedOn },
        },
      };
    });
  }

  cancelBoardPaper(
    ctx: SchoolContext,
    scrutinyId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const scrutiny = await scrutinyOf(tx, scrutinyId);
      await requireCouncilPaperRecorder(tx, ctx, scrutiny.classGroupId);
      const id = await cancelStandingPaperRecord(
        tx,
        ctx,
        BOARD_PAPER,
        scrutinyId,
        input.reason,
        NO_PAPER,
      );
      return {
        result: { id },
        record: {
          action: 'scrutiny.board_paper_signature_cancel',
          targetId: scrutinyId,
          details: { paperSignatureId: id, reason: input.reason },
        },
      };
    });
  }

  // --- Helpers ------------------------------------------------------------------------------

  private async meetingMinutesOf(tx: TenantTransaction, meetingId: string, version: number) {
    const versions = await tx
      .select()
      .from(meetingMinutes)
      .where(eq(meetingMinutes.meetingId, meetingId))
      .orderBy(desc(meetingMinutes.version));
    const row = versions.find((v) => v.version === version);
    if (!row) throw notFound('minutes_not_found', 'Versione del verbale inesistente.');
    return { row, latest: versions[0]?.version === version };
  }

  private async meetingMinutesView(tx: TenantTransaction, meetingId: string, minutesId: string) {
    const policy = await collegialSignaturePolicyOfSchool(tx);
    const attendance = await tx
      .select()
      .from(meetingAttendance)
      .where(eq(meetingAttendance.meetingId, meetingId));
    const named = (role: 'chair' | 'secretary') => {
      const a = attendance.find((r) => r.role === role);
      return a ? { userId: a.userId, displayName: a.displayName } : null;
    };
    const rows = await tx
      .select()
      .from(meetingMinutesSignatures)
      .where(eq(meetingMinutesSignatures.minutesId, minutesId))
      .orderBy(asc(meetingMinutesSignatures.createdAt));
    return viewOf(
      policy.minutes,
      minutesSlots({ chair: named('chair'), secretary: named('secretary') }),
      await givenOf(tx, rows),
      await paperOf(tx, MEETING_PAPER, minutesId),
    );
  }

  private async scrutinyMinutesView(
    tx: TenantTransaction,
    scrutiny: typeof scrutinies.$inferSelect,
    minutesId: string,
  ) {
    const policy = await collegialSignaturePolicyOfSchool(tx);
    const rows = await tx
      .select()
      .from(scrutinyMinutesSignatures)
      .where(eq(scrutinyMinutesSignatures.minutesId, minutesId))
      .orderBy(asc(scrutinyMinutesSignatures.createdAt));
    return viewOf(
      policy.minutes,
      minutesSlots({ chair: await coordinatorOf(tx, scrutiny.classGroupId) }),
      await givenOf(tx, rows),
      await paperOf(tx, SCRUTINY_PAPER, minutesId),
    );
  }

  private async boardView(tx: TenantTransaction, scrutiny: typeof scrutinies.$inferSelect) {
    const policy = await collegialSignaturePolicyOfSchool(tx);
    const rows = await tx
      .select()
      .from(scrutinyBoardSignatures)
      .where(eq(scrutinyBoardSignatures.scrutinyId, scrutiny.id))
      .orderBy(asc(scrutinyBoardSignatures.createdAt));
    const day = scrutiny.closedAt ? todayInItaly(scrutiny.closedAt) : todayInItaly();
    return viewOf(
      policy.board,
      boardSlots(await councilTeachers(tx, scrutiny.classGroupId, day), policy.boardTeachersSign, {
        chair: await coordinatorOf(tx, scrutiny.classGroupId),
      }),
      await givenOf(tx, rows),
      await paperOf(tx, BOARD_PAPER, scrutiny.id),
    );
  }
}

async function minutesClosed(tx: TenantTransaction, meetingId: string): Promise<boolean> {
  const rows = await tx
    .select({ approvedAt: meetingMinutes.approvedAt })
    .from(meetingMinutes)
    .where(eq(meetingMinutes.meetingId, meetingId));
  return rows.some((r) => r.approvedAt !== null);
}

/**
 * The secretary of a meeting signs: the secretary named for the body, if the convocation has
 * one with an account; otherwise a convened member who took the minutes (the chair signs as
 * chair, never twice).
 */
async function requireMeetingSecretary(
  tx: TenantTransaction,
  ctx: SchoolContext,
  meetingId: string,
) {
  const rows = await tx
    .select({ userId: meetingAttendance.userId, role: meetingAttendance.role })
    .from(meetingAttendance)
    .where(eq(meetingAttendance.meetingId, meetingId));
  const named = rows.filter((r) => r.role === 'secretary' && r.userId);
  const ok = named.length
    ? named.some((r) => r.userId === ctx.userId)
    : rows.some((r) => r.userId === ctx.userId);
  if (!ok)
    throw forbidden(
      'secretary_required',
      'Firma come segretario chi ha verbalizzato la riunione tra i convocati.',
    );
}

/**
 * Who signs the minutes of a meeting as chair: whoever presides the body (its chair member, the
 * coordinator for a class council) or the presidenza. A signature as chair is a personal act: the
 * office records «firmato su carta», it does not sign in the chair's name.
 */
async function requireMeetingChairSigner(
  tx: TenantTransaction,
  ctx: SchoolContext,
  body: typeof collegialBodies.$inferSelect,
) {
  if (hasAnyRole(ctx, PRESIDENZA_ROLES)) return;
  let role: BodyMemberRole | null =
    (await membersOf(tx, body)).find((m) => m.userId === ctx.userId && !m.byRight)?.role ?? null;
  if (
    role === null &&
    body.kind === 'class_council' &&
    body.classGroupId &&
    (await isClassCoordinator(tx, ctx, body.classGroupId, todayInItaly()))
  )
    role = 'chair';
  if (!bodyRoleMay(role, 'convene'))
    throw forbidden(
      'chair_signer_required',
      'Firma come presidente chi presiede l’organo o la presidenza.',
    );
}

/**
 * Who signs for a class council in a scrutinio: as chair whoever presides it (the coordinator or
 * the presidenza); as secretary or teacher a teacher of the class.
 */
async function requireCouncilRole(
  tx: TenantTransaction,
  ctx: SchoolContext,
  scrutiny: typeof scrutinies.$inferSelect,
  role: CollegialSignerRole,
) {
  if (role === 'chair') {
    // A signature as chair is a personal act: the coordinator or the presidenza, never the office.
    if (hasAnyRole(ctx, PRESIDENZA_ROLES)) return;
    if (await isClassCoordinator(tx, ctx, scrutiny.classGroupId, todayInItaly())) return;
    throw forbidden(
      'chair_signer_required',
      'Firma come presidente chi presiede il consiglio: il coordinatore o la presidenza.',
    );
  }
  const day = scrutiny.closedAt ? todayInItaly(scrutiny.closedAt) : todayInItaly();
  if (await teachesClass(tx, ctx.userId, scrutiny.classGroupId, day)) return;
  if (await teachesClass(tx, ctx.userId, scrutiny.classGroupId, todayInItaly())) return;
  throw forbidden('council_member_required', 'Firmano i docenti del consiglio di classe.');
}

async function scrutinyOf(tx: TenantTransaction, id: string) {
  const [row] = await tx.select().from(scrutinies).where(eq(scrutinies.id, id));
  if (!row) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
  return row;
}

async function scrutinyMinutesOf(tx: TenantTransaction, scrutinyId: string, version: number) {
  const versions = await tx
    .select()
    .from(scrutinyMinutes)
    .where(eq(scrutinyMinutes.scrutinyId, scrutinyId))
    .orderBy(desc(scrutinyMinutes.version));
  const row = versions.find((v) => v.version === version);
  if (!row) throw notFound('minutes_not_found', 'Versione del verbale inesistente.');
  return { row, latest: versions[0]?.version === version };
}

async function coordinatorOf(tx: TenantTransaction, classGroupId: string) {
  const [row] = await tx
    .select({ userId: users.id, displayName: users.displayName })
    .from(classGroups)
    .innerJoin(users, eq(users.id, classGroups.coordinatorId))
    .where(eq(classGroups.id, classGroupId));
  return row ?? null;
}

/** The teachers of the class on `day`: the council that signs the tabellone, once each. */
async function councilTeachers(tx: TenantTransaction, classGroupId: string, day: string) {
  const rows = await tx
    .selectDistinct({ userId: users.id, displayName: users.displayName })
    .from(teachings)
    .innerJoin(users, eq(users.id, teachings.teacherId))
    .where(
      and(
        eq(teachings.classGroupId, classGroupId),
        or(isNull(teachings.startsOn), lte(teachings.startsOn, day)),
        or(isNull(teachings.endsOn), gte(teachings.endsOn, day)),
      ),
    )
    .orderBy(asc(users.displayName));
  return rows;
}
