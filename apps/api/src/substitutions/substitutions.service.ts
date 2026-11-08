import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateSubstitution,
  Substitution,
  SubstitutionSheet,
} from '@registro/contracts';
import {
  hourBankEntries,
  lessonSignatures,
  memberships,
  schoolYears,
  substitutionPaperSignatures,
  substitutionSheets,
  substitutions,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  checkPaperSignature,
  checkSubstitution,
  entriesOn,
  newId,
  sheetHasSignatures,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';
import { cancelClassChange } from '../class-events/class-changes';
import {
  ADMIN_ROLES,
  PRESIDENZA_ROLES,
  requireAnyRole,
  requireClassRegisterAccess,
} from '../common/access';
import { type ActionRecord, SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { substitutionSignaturePolicyOf } from '../school-settings/criteria';
import { signatureTraces, withProgress } from './signature-traces';

const REFUSALS = {
  substitute_is_absent_teacher: 'Il supplente non può essere il docente assente.',
  substitute_busy: 'Il supplente ha già una classe in quell’ora.',
} as const;

const PAPER_REFUSALS = {
  paper_not_used:
    'La scuola usa solo il registro per le supplenze: cambia la scelta in «Firme delle supplenze».',
  substitution_cancelled: 'La supplenza è stata annullata.',
  already_marked: 'La supplenza è già segnata come firmata sul foglio.',
} as const;

/**
 * Supplenze: the principal or the vice-principal assigns one hour of an absent teacher's post to
 * a colleague, who may then sign that hour and keep the class register for the day.
 */
@Injectable()
export class SubstitutionsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateSubstitution): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, (tx) => insertSubstitution(tx, ctx, input));
  }

  /**
   * A substitution not yet used: once the substitute has signed, the signature comes first. The
   * hour bank entry it recovered, if any, is annulled with it.
   */
  cancel(
    ctx: SchoolContext,
    substitutionId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(substitutions)
        .where(eq(substitutions.id, substitutionId));
      if (!row) throw notFound('substitution_not_found', 'Supplenza inesistente.');
      const signed = await tx
        .select({ lessonId: lessonSignatures.lessonId })
        .from(lessonSignatures)
        .where(
          and(
            eq(lessonSignatures.substitutionId, substitutionId),
            isNull(lessonSignatures.cancelledAt),
          ),
        )
        .limit(1);
      if (signed.length > 0)
        throw unprocessable(
          'substitution_signed',
          'Il supplente ha già firmato: annulla prima la firma o la lezione.',
        );
      const onPaper = await tx
        .select({ id: substitutionPaperSignatures.id })
        .from(substitutionPaperSignatures)
        .where(
          and(
            eq(substitutionPaperSignatures.substitutionId, substitutionId),
            isNull(substitutionPaperSignatures.cancelledAt),
          ),
        )
        .limit(1);
      if (onPaper.length > 0)
        throw unprocessable(
          'substitution_signed',
          'Il supplente ha firmato sul foglio: annulla prima il segno «firmato sul foglio».',
        );
      await tx
        .update(substitutions)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(substitutions.id, substitutionId));
      // An anticipation: the class no longer leaves early, and its families are told no more.
      const { noticeId } = row.classEventId
        ? await cancelClassChange(tx, ctx, row.classEventId, input.reason)
        : { noticeId: null };
      // The owed minutes it recovered are owed again: their entry is annulled with it.
      await tx
        .update(hourBankEntries)
        .set(cancellationBy(ctx, input.reason))
        .where(
          and(
            eq(hourBankEntries.substitutionId, substitutionId),
            isNull(hourBankEntries.cancelledAt),
          ),
        );
      return {
        result: { id: substitutionId },
        record: {
          action: 'substitution.cancel',
          targetId: substitutionId,
          // The new notice to the families, if the class's change was taken back (SUB-8).
          details: { ...input, ...(noticeId ? { noticeId } : {}) },
        },
      };
    });
  }

  forClass(
    ctx: SchoolContext,
    classGroupId: string,
    from: string,
    to: string,
  ): Promise<Substitution[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, to);
      return this.list(tx, eq(substitutions.classGroupId, classGroupId), from, to);
    });
  }

  /** The substitute acknowledges a substitution (presa visione), once. */
  acknowledge(ctx: SchoolContext, substitutionId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(substitutions)
        .where(eq(substitutions.id, substitutionId));
      if (!row || row.substituteId !== ctx.userId)
        throw notFound('substitution_not_found', 'Supplenza inesistente.');
      if (row.cancelledAt)
        throw unprocessable('substitution_cancelled', 'La supplenza è stata annullata.');
      if (!row.seenAt)
        await tx
          .update(substitutions)
          .set({ seenAt: new Date() })
          .where(and(eq(substitutions.id, substitutionId), isNull(substitutions.seenAt)));
      return {
        result: { id: substitutionId },
        record: { action: 'substitution.acknowledge', targetId: substitutionId, details: {} },
      };
    });
  }

  /**
   * «Firmato sul foglio» (SUB-7): the office or the presidenza records that the substitute signed
   * the paper sheet. Where the school takes paper; once per substitution, until cancelled.
   */
  markPaperSigned(ctx: SchoolContext, substitutionId: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(substitutions)
        .where(eq(substitutions.id, substitutionId));
      if (!row) throw notFound('substitution_not_found', 'Supplenza inesistente.');
      const standing = await tx
        .select({ id: substitutionPaperSignatures.id })
        .from(substitutionPaperSignatures)
        .where(
          and(
            eq(substitutionPaperSignatures.substitutionId, substitutionId),
            isNull(substitutionPaperSignatures.cancelledAt),
          ),
        )
        .limit(1);
      const check = checkPaperSignature(await substitutionSignaturePolicyOf(tx), {
        cancelled: row.cancelledAt !== null,
        marked: standing.length > 0,
      });
      if (!check.ok) throw unprocessable(check.reason, PAPER_REFUSALS[check.reason]);
      const id = newId('substitutionPaperSignature');
      // A second standing mark is refused by a unique index too (409).
      await tx.insert(substitutionPaperSignatures).values({
        id,
        schoolId: ctx.schoolId,
        substitutionId,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'substitution.paper_sign',
          targetId: substitutionId,
          details: { paperSignatureId: id },
        },
      };
    });
  }

  /** The mark was wrong: it is cancelled with a reason, never deleted. */
  cancelPaperSigned(
    ctx: SchoolContext,
    substitutionId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [mark] = await tx
        .select({ id: substitutionPaperSignatures.id })
        .from(substitutionPaperSignatures)
        .where(
          and(
            eq(substitutionPaperSignatures.substitutionId, substitutionId),
            isNull(substitutionPaperSignatures.cancelledAt),
          ),
        );
      if (!mark)
        throw notFound('paper_signature_not_found', 'La supplenza non è segnata come firmata.');
      await tx
        .update(substitutionPaperSignatures)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(substitutionPaperSignatures.id, mark.id));
      return {
        result: { id: mark.id },
        record: {
          action: 'substitution.paper_sign_cancel',
          targetId: substitutionId,
          details: { paperSignatureId: mark.id, reason: input.reason },
        },
      };
    });
  }

  /** The day's signature sheet, to attach its signed paper (SUB-7); id null = none yet. */
  sheet(ctx: SchoolContext, date: string): Promise<SubstitutionSheet> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [row] = await tx
        .select({ id: substitutionSheets.id })
        .from(substitutionSheets)
        .where(eq(substitutionSheets.date, date));
      const policy = await substitutionSignaturePolicyOf(tx);
      return { id: row?.id ?? null, date, sheetSignatures: sheetHasSignatures(policy) };
    });
  }

  /** The day's sheet, made once: the second call answers the same id. */
  openSheet(ctx: SchoolContext, date: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ id: substitutionSheets.id })
        .from(substitutionSheets)
        .where(eq(substitutionSheets.date, date));
      const id = row?.id ?? newId('substitutionSheet');
      if (!row)
        await tx
          .insert(substitutionSheets)
          .values({ id, schoolId: ctx.schoolId, date, createdBy: ctx.userId });
      return {
        result: { id },
        record: { action: 'substitution.sheet_open', targetId: id, details: { date } },
      };
    });
  }

  /** The hours the signed-in teacher covers. */
  mine(ctx: SchoolContext, from: string, to: string): Promise<Substitution[]> {
    return this.actions.read(ctx, (tx) =>
      this.list(tx, eq(substitutions.substituteId, ctx.userId), from, to),
    );
  }

  private async list(tx: TenantTransaction, where: SQL, from: string, to: string) {
    const rows = await tx
      .select({
        substitution: substitutions,
        subjectId: teachings.subjectId,
        absentTeacherId: teachings.teacherId,
        substituteName: users.displayName,
      })
      .from(substitutions)
      .innerJoin(teachings, eq(teachings.id, substitutions.teachingId))
      .innerJoin(users, eq(users.id, substitutions.substituteId))
      .where(and(where, gte(substitutions.date, from), lte(substitutions.date, to)))
      .orderBy(asc(substitutions.date), asc(substitutions.slot));
    const traceOf = await signatureTraces(
      tx,
      rows.map((r) => r.substitution.id),
    );
    const policy = await substitutionSignaturePolicyOf(tx);
    return rows.map((r) => ({
      id: r.substitution.id,
      classGroupId: r.substitution.classGroupId,
      teachingId: r.substitution.teachingId,
      subjectId: r.subjectId,
      absentTeacherId: r.absentTeacherId,
      date: r.substitution.date,
      slot: r.substitution.slot,
      substituteId: r.substitution.substituteId,
      substituteName: r.substituteName,
      authorisedBy: r.substitution.authorisedBy,
      seenAt: r.substitution.seenAt?.toISOString() ?? null,
      cancellation: cancellationOf(r.substitution),
      kind: r.substitution.kind,
      movedSlot: r.substitution.movedSlot,
      ...withProgress(traceOf(r.substitution.id), r.substitution.seenAt, policy),
    }));
  }
}

/**
 * Inserts a substitution inside the caller's transaction (the cover dashboard uses it too), with
 * every check: a valid teaching post, a teacher of the school, free in that hour. The caller has
 * checked the role (presidenza).
 */
export async function insertSubstitution(
  tx: TenantTransaction,
  ctx: SchoolContext,
  input: CreateSubstitution,
  // The cover dashboard knows when a lesson of the substitute's own leaves them free (class away,
  // followed students away, support in the class to cover).
  // An anticipation (SUB-6): the substitute's own lesson of `movedSlot` moves here, the class
  // leaves before it (the early exit `classEventId`, written by the caller).
  options: {
    substituteBusy?: boolean;
    anticipation?: { movedSlot: number; classEventId: string };
  } = {},
): Promise<{ result: CreatedResponse; record: ActionRecord }> {
  const id = newId('substitution');
  const [post] = await tx
    .select({ teaching: teachings, year: schoolYears })
    .from(teachings)
    .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
    .where(eq(teachings.id, input.teachingId));
  if (!post) throw notFound('teaching_not_found', 'Cattedra inesistente.');
  const { teaching, year } = post;
  if (
    input.date < year.startsOn ||
    input.date > year.endsOn ||
    (teaching.startsOn && input.date < teaching.startsOn) ||
    (teaching.endsOn && input.date > teaching.endsOn)
  )
    throw badRequest('teaching_not_valid_on_date', 'La cattedra non è valida in quella data.');
  if (!(await isSchoolTeacher(tx, input.substituteId, input.date)))
    throw badRequest('substitute_not_teacher', 'Il supplente deve essere un docente della scuola.');

  const check = checkSubstitution({
    absentTeacherId: teaching.teacherId,
    substituteId: input.substituteId,
    substituteBusy:
      options.substituteBusy ?? (await teacherBusy(tx, input.substituteId, input.date, input.slot)),
  });
  if (!check.ok) throw unprocessable(check.reason, REFUSALS[check.reason]);

  // A second standing substitution for the same hour is refused by a unique index (409).
  await tx.insert(substitutions).values({
    id,
    schoolId: ctx.schoolId,
    classGroupId: teaching.classGroupId,
    teachingId: teaching.id,
    date: input.date,
    slot: input.slot,
    substituteId: input.substituteId,
    authorisedBy: ctx.userId,
    ...(options.anticipation
      ? {
          kind: 'anticipation' as const,
          movedSlot: options.anticipation.movedSlot,
          classEventId: options.anticipation.classEventId,
        }
      : {}),
  });
  // The substitute hears at once (email too, by default): day, hour and class are behind the
  // login, never the reason of the absence.
  await notify(tx, ctx.userId, ctx.schoolId, {
    kind: 'substitution',
    targetId: id,
    userIds: [input.substituteId],
  });
  return {
    result: { id },
    record: {
      action: 'substitution.create',
      targetId: id,
      details: {
        classGroupId: teaching.classGroupId,
        teachingId: teaching.id,
        date: input.date,
        slot: input.slot,
        substituteId: input.substituteId,
      },
    },
  };
}

export async function isSchoolTeacher(tx: TenantTransaction, userId: string, date: string) {
  const rows = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        inArray(memberships.role, ['teacher', 'class_coordinator']),
        or(isNull(memberships.startsOn), lte(memberships.startsOn, date)),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, date)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Busy in that hour: their own timetable, or another standing substitution. */
export async function teacherBusy(
  tx: TenantTransaction,
  userId: string,
  date: string,
  slot: number,
): Promise<boolean> {
  const own = await tx
    .select({ entry: timetableEntries })
    .from(timetableEntries)
    .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
    .where(and(eq(teachings.teacherId, userId), eq(timetableEntries.slot, slot)));
  if (
    entriesOn(
      own.map((r) => r.entry),
      date,
    ).length > 0
  )
    return true;
  const covering = await tx
    .select({ id: substitutions.id })
    .from(substitutions)
    .where(
      and(
        eq(substitutions.substituteId, userId),
        eq(substitutions.date, date),
        eq(substitutions.slot, slot),
        isNull(substitutions.cancelledAt),
      ),
    )
    .limit(1);
  return covering.length > 0;
}
