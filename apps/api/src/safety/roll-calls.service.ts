import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateEvacuationRollCall,
  EvacuationRollCall,
  EvacuationSummary,
} from '@registro/contracts';
import { classEvents, classGroups, evacuationRollCalls } from '@registro/db';
import {
  drillSummary,
  newId,
  parseClock,
  rollCallOf,
  rollCallSourceAllowed,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  isAdmin,
  PRESIDENZA_ROLES,
  requireAnyRole,
  requireClassRegisterAccess,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { enrolledOn } from '../presence/day-presence';
import { cancellationBy, cancellationOf, type Tx } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { paperRegisterPolicyOf } from '../school-settings/criteria';
import { classEvacuation } from './safety.service';

type Row = typeof evacuationRollCalls.$inferSelect;

const toRollCall = (r: Row): EvacuationRollCall => ({
  id: r.id,
  classGroupId: r.classGroupId,
  date: r.date,
  slot: r.slot,
  time: r.listTime,
  calledAt: r.calledAt,
  source: r.source,
  classEventId: r.classEventId,
  expectedCount: r.expectedCount,
  presentStudentIds: r.presentStudentIds,
  missingStudentIds: r.missingStudentIds,
  extraStudentIds: r.extraStudentIds,
  note: r.note,
  recordedBy: r.recordedBy,
  recordedAt: r.createdAt.toISOString(),
  cancellation: cancellationOf(r),
});

/**
 * The roll call at the assembly point of an evacuation (HYB-11): the teacher saves it from the
 * phone, or the office records the ticked sheet, as the school chose; linked to the class's
 * evacuation drill of that day, summed up for the presidenza over the year.
 */
@Injectable()
export class RollCallsService {
  constructor(private readonly actions: SchoolActions) {}

  /**
   * Saves a roll call: who was expected in the room at that hour (the evacuation list, worked out
   * again by the API), who of them is present, who is missing, who came without being expected.
   */
  create(
    ctx: SchoolContext,
    classGroupId: string,
    input: CreateEvacuationRollCall,
  ): Promise<CreatedResponse> {
    if (input.source === 'paper') requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('evacuationRollCall');
    return this.actions.write(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, input.date);
      if (
        !rollCallSourceAllowed((await paperRegisterPolicyOf(tx)).evacuationRollCall, input.source)
      )
        throw unprocessable(
          'roll_call_source_not_used',
          input.source === 'paper'
            ? 'La scuola salva l’appello solo dal registro del docente: cambia la scelta in «Registro su carta» nei parametri.'
            : 'La scuola registra l’appello solo dal foglio spuntato, in segreteria.',
        );
      if (input.date > todayInItaly())
        throw unprocessable('future_day', 'L’appello si salva il giorno della prova o dopo.');
      const time = input.time ?? null;
      const list = await classEvacuation(
        tx,
        classGroupId,
        input.date,
        input.slot,
        time === null ? null : (parseClock(time) as number),
        time,
      );
      const enrolled = await enrolledOn(tx, classGroupId, input.date);
      const outcome = rollCallOf(
        list.expected.map((p) => p.studentId),
        enrolled.map((s) => s.id),
        input.presentStudentIds,
      );
      if (!outcome.ok)
        throw outcome.reason === 'not_enrolled'
          ? badRequest('not_enrolled', 'Uno degli studenti segnati non è della classe.')
          : unprocessable('nobody_expected', 'A quell’ora nessuno studente era atteso in aula.');
      const [standing] = await tx
        .select({ id: evacuationRollCalls.id })
        .from(evacuationRollCalls)
        .where(
          and(
            eq(evacuationRollCalls.classGroupId, classGroupId),
            eq(evacuationRollCalls.date, input.date),
            eq(evacuationRollCalls.slot, input.slot),
            isNull(evacuationRollCalls.cancelledAt),
          ),
        );
      if (standing)
        throw conflict(
          'roll_call_exists',
          'L’appello di quest’ora è già salvato: annullalo con il motivo per salvarne un altro.',
        );
      const drill = await drillOf(tx, classGroupId, input.date, input.slot);
      const { present, missing, extra } = outcome.rollCall;
      await tx.insert(evacuationRollCalls).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId,
        date: input.date,
        slot: input.slot,
        listTime: time,
        calledAt: input.calledAt,
        source: input.source,
        classEventId: drill,
        expectedCount: list.expected.length,
        presentStudentIds: present,
        missingStudentIds: missing,
        extraStudentIds: extra,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      // Counts only in the audit log: who is missing is in the row.
      return {
        result: { id },
        record: {
          action: 'evacuation.roll_call',
          targetId: id,
          details: {
            classGroupId,
            date: input.date,
            slot: input.slot,
            source: input.source,
            classEventId: drill,
            expected: list.expected.length,
            present: present.length,
            missing: missing.length,
            extra: extra.length,
          },
        },
      };
    });
  }

  /** The roll calls of a class in a range, cancelled ones too, for who had it on each day. */
  list(
    ctx: SchoolContext,
    classGroupId: string,
    from: string,
    to: string,
  ): Promise<EvacuationRollCall[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, to);
      const rows = await tx
        .select()
        .from(evacuationRollCalls)
        .where(
          and(
            eq(evacuationRollCalls.classGroupId, classGroupId),
            gte(evacuationRollCalls.date, from),
            lte(evacuationRollCalls.date, to),
          ),
        )
        .orderBy(asc(evacuationRollCalls.date), asc(evacuationRollCalls.slot));
      // Access is per day: a teacher who has the class on `to` does not read the roll calls of
      // days when they did not keep its register.
      if (!isAdmin(ctx))
        for (const date of new Set(rows.map((r) => r.date)))
          if (date !== to) await requireClassRegisterAccess(tx, ctx, classGroupId, date);
      return rows.map(toRollCall);
    });
  }

  /** A wrong roll call is cancelled with a reason: by who saved it, or the office. */
  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(evacuationRollCalls)
        .where(eq(evacuationRollCalls.id, id));
      if (!row || row.cancelledAt)
        throw notFound('roll_call_not_found', 'Appello inesistente o già annullato.');
      if (!isAdmin(ctx) && row.recordedBy !== ctx.userId)
        throw forbidden(
          'not_your_roll_call',
          'Può annullare l’appello solo chi l’ha salvato o la segreteria.',
        );
      await tx
        .update(evacuationRollCalls)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(evacuationRollCalls.id, id));
      return {
        result: { id },
        record: { action: 'evacuation.roll_call_cancel', targetId: id, details: input },
      };
    });
  }

  /** The year's evacuations by class, for the presidenza: also the classes without one. */
  summary(ctx: SchoolContext, schoolYearId: string): Promise<EvacuationSummary> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const classes = await tx
        .select({ id: classGroups.id, level: classGroups.level, section: classGroups.section })
        .from(classGroups)
        .where(eq(classGroups.schoolYearId, schoolYearId))
        .orderBy(asc(classGroups.level), asc(classGroups.section));
      const rows = classes.length
        ? await tx
            .select({
              classGroupId: evacuationRollCalls.classGroupId,
              date: evacuationRollCalls.date,
              classEventId: evacuationRollCalls.classEventId,
              missing: evacuationRollCalls.missingStudentIds,
            })
            .from(evacuationRollCalls)
            .where(
              and(
                inArray(
                  evacuationRollCalls.classGroupId,
                  classes.map((c) => c.id),
                ),
                isNull(evacuationRollCalls.cancelledAt),
              ),
            )
        : [];
      const summary = drillSummary(
        classes.map((c) => c.id),
        rows.map((r) => ({
          classGroupId: r.classGroupId,
          date: r.date,
          drill: r.classEventId !== null,
          missing: r.missing.length,
        })),
      );
      return {
        schoolYearId,
        classes: summary.map((s) => {
          const c = classes.find((x) => x.id === s.classGroupId);
          return { ...s, className: c ? `${c.level}ª ${c.section}` : s.classGroupId };
        }),
      };
    });
  }
}

/**
 * The class's standing evacuation drill of the day the roll call belongs to: the one covering the
 * hour (or the whole day), else the first of the day; null when none is annotated.
 */
async function drillOf(
  tx: Tx,
  classGroupId: string,
  date: string,
  slot: number,
): Promise<string | null> {
  const drills = await tx
    .select({ id: classEvents.id, fromSlot: classEvents.fromSlot, toSlot: classEvents.toSlot })
    .from(classEvents)
    .where(
      and(
        eq(classEvents.classGroupId, classGroupId),
        eq(classEvents.date, date),
        eq(classEvents.kind, 'evacuation_drill'),
        isNull(classEvents.cancelledAt),
      ),
    )
    .orderBy(asc(classEvents.createdAt));
  const covering = drills.find(
    (d) => d.fromSlot === null || (slot >= d.fromSlot && slot <= (d.toSlot ?? d.fromSlot)),
  );
  return (covering ?? drills[0])?.id ?? null;
}
