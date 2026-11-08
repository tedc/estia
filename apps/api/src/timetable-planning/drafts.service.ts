import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  CreateTimetableDraft,
  LockTimetableHours,
  PublishTimetableDraft,
  RegenerateTimetableDraft,
  SwapTimetableHours,
  TimetableDraft,
  TimetableDraftList,
  TimetableDraftSummary,
} from '@registro/contracts';
import {
  schoolYears,
  type TenantTransaction,
  teachings,
  timetableDrafts,
  timetableEntries,
  users,
} from '@registro/db';
import {
  addDays,
  carryLocks,
  type DraftHour,
  describeLostLock,
  describeSetup,
  describeSwapRefusal,
  describeViolation,
  newId,
  type SolverInput,
  type SolverResult,
  solveTimetable,
  swapHours,
  wishTally,
} from '@registro/domain';
import { and, desc, eq, gte, inArray, isNull, lte, notInArray, or } from 'drizzle-orm';
import { ADMIN_ROLES, hasCapability, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { namesOf, prepareFrom } from './prepare';
import { readPlanning } from './timetable-planning.service';
import { outcomesIn } from './wishes.service';

type DraftRow = typeof timetableDrafts.$inferSelect;
type Tx = TenantTransaction;

/**
 * Drafts of the timetable (ORA-3): the presidenza asks, the worker generates, everyone in the
 * office compares them by their costs. Nothing here touches the timetable in force.
 */
@Injectable()
export class TimetableDraftsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateTimetableDraft): Promise<CreatedResponse> {
    requirePresidenza(ctx);
    const id = newId('timetableDraft');
    const seed = input.seed ?? randomInt(0, 2_147_483_647);
    return this.actions.write(ctx, async (tx) => {
      const { prepared } = await prepareDraft(tx, input.schoolYearId, seed, input.iterations);
      await tx.insert(timetableDrafts).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        seed,
        iterations: input.iterations,
        input: prepared.input,
        lessonPosts: prepared.lessonPosts,
        requestedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'timetable_draft.create',
          targetId: id,
          details: { schoolYearId: input.schoolYearId, seed, iterations: input.iterations },
        },
      };
    });
  }

  /**
   * «Rigenera» (ORA-4): a new draft from today's data, the locked hours of this one fixed where
   * they are. Locked hours whose lesson is gone, or that no longer fit the week, are refused with
   * their reasons, before the worker starts.
   */
  regenerate(
    ctx: SchoolContext,
    id: string,
    input: RegenerateTimetableDraft,
  ): Promise<CreatedResponse> {
    requirePresidenza(ctx);
    const nextId = newId('timetableDraft');
    const seed = input.seed ?? randomInt(0, 2_147_483_647);
    return this.actions.write(ctx, async (tx) => {
      const [from] = await tx.select().from(timetableDrafts).where(eq(timetableDrafts.id, id));
      if (!from) throw notFound('draft_not_found', 'Bozza inesistente.');
      const result = from.result as SolverResult | null;
      if (from.status !== 'done' || !result)
        throw unprocessable('draft_not_ready', 'La bozza non è ancora stata generata.');
      const iterations = input.iterations ?? from.iterations;
      const { planning, prepared } = await prepareDraft(tx, from.schoolYearId, seed, iterations);
      const locked = from.locked as DraftHour[];
      const { fixed, lost } = carryLocks(
        {
          input: from.input as SolverInput,
          lessonPosts: from.lessonPosts as Record<string, string[]>,
          placements: result.placements,
          locked,
        },
        prepared.lessonPosts,
      );
      const names = namesOf(planning, prepared.lessonPosts, prepared.input);
      if (lost.length > 0)
        throw unprocessable(
          'locked_hours_lost',
          lost.map((h) => describeLostLock(h, names)).join(' '),
        );
      const solverInput: SolverInput = { ...prepared.input, ...(fixed.length ? { fixed } : {}) };
      // Without moves the generator only checks the data, the fixed hours with them.
      const setup = fixed.length ? solveTimetable({ ...solverInput, iterations: 0 }).setup : [];
      const fixedProblems = setup.filter((p) => p.kind.startsWith('fixed_'));
      if (fixedProblems.length > 0)
        throw unprocessable(
          'locked_hours_invalid',
          fixedProblems.map((p) => describeSetup(p, names)).join(' '),
        );
      await tx.insert(timetableDrafts).values({
        id: nextId,
        schoolId: ctx.schoolId,
        schoolYearId: from.schoolYearId,
        seed,
        iterations,
        input: solverInput,
        lessonPosts: prepared.lessonPosts,
        locked,
        basedOn: from.id,
        requestedBy: ctx.userId,
      });
      return {
        result: { id: nextId },
        record: {
          action: 'timetable_draft.regenerate',
          targetId: nextId,
          details: { basedOn: from.id, seed, iterations, locked: locked.length },
        },
      };
    });
  }

  /**
   * A change by hand (ORA-4): two hours of the same class exchange their lessons. Refused when it
   * breaks a hard rule the draft did not break already, with the rules as in the report; the
   * costs are counted again. A published draft no longer changes: regenerate it instead.
   */
  swap(ctx: SchoolContext, id: string, input: SwapTimetableHours): Promise<CreatedResponse> {
    requirePresidenza(ctx);
    return this.actions.write(ctx, async (tx) => {
      const draft = await readyDraft(tx, id);
      if (draft.publishedFrom)
        throw unprocessable(
          'already_published',
          'La bozza è già in vigore: rigenerala e pubblica la nuova.',
        );
      const solverInput = draft.input as SolverInput;
      const result = draft.result as SolverResult;
      const outcome = swapHours(
        solverInput,
        result.placements,
        draft.locked as DraftHour[],
        { classId: input.classGroupId, ...input.from },
        input.to,
      );
      if (!outcome.ok) {
        const planning = await readPlanning(tx, draft.schoolYearId);
        const names = namesOf(planning, draft.lessonPosts as Record<string, string[]>, solverInput);
        const code =
          outcome.problem === 'breaks_rules' || outcome.problem === 'setup'
            ? 'swap_breaks_rules'
            : outcome.problem;
        throw unprocessable(code, describeSwapRefusal(outcome, names));
      }
      await tx
        .update(timetableDrafts)
        .set({ result: outcome.result, editedAt: new Date(), editedBy: ctx.userId })
        .where(eq(timetableDrafts.id, id));
      return {
        result: { id },
        record: {
          action: 'timetable_draft.swap',
          targetId: id,
          details: { classGroupId: input.classGroupId, from: input.from, to: input.to },
        },
      };
    });
  }

  /** The locked hours of a draft, all of them: they stay where they are when it regenerates. */
  lock(ctx: SchoolContext, id: string, input: LockTimetableHours): Promise<CreatedResponse> {
    requirePresidenza(ctx);
    return this.actions.write(ctx, async (tx) => {
      const draft = await readyDraft(tx, id);
      const solverInput = draft.input as SolverInput;
      const classOf = new Map(solverInput.lessons.map((l) => [l.id, l.classId]));
      const cells = new Set(
        (draft.result as SolverResult).placements.map(
          (p) => `${classOf.get(p.lessonId)}|${p.day}|${p.slot}`,
        ),
      );
      const seen = new Set<string>();
      const locked: DraftHour[] = [];
      for (const h of input.hours) {
        const key = `${h.classGroupId}|${h.day}|${h.slot}`;
        if (!cells.has(key))
          throw unprocessable('hour_not_found', 'Quell’ora non c’è nella giornata della classe.');
        if (seen.has(key)) continue;
        seen.add(key);
        locked.push({ classId: h.classGroupId, day: h.day, slot: h.slot });
      }
      await tx.update(timetableDrafts).set({ locked }).where(eq(timetableDrafts.id, id));
      return {
        result: { id },
        record: {
          action: 'timetable_draft.lock',
          targetId: id,
          details: { locked: locked.length },
        },
      };
    });
  }

  list(ctx: SchoolContext, schoolYearId: string): Promise<TimetableDraftList> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ d: timetableDrafts, by: users.displayName })
        .from(timetableDrafts)
        .innerJoin(users, eq(users.id, timetableDrafts.requestedBy))
        .where(eq(timetableDrafts.schoolYearId, schoolYearId))
        .orderBy(desc(timetableDrafts.createdAt));
      return { drafts: rows.map((r) => summaryOf(r.d, r.by)) };
    });
  }

  get(ctx: SchoolContext, id: string): Promise<TimetableDraft> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [row] = await tx
        .select({ d: timetableDrafts, by: users.displayName })
        .from(timetableDrafts)
        .innerJoin(users, eq(users.id, timetableDrafts.requestedBy))
        .where(eq(timetableDrafts.id, id));
      if (!row) throw notFound('draft_not_found', 'Bozza inesistente.');
      const planning = await readPlanning(tx, row.d.schoolYearId);
      const lessonPosts = row.d.lessonPosts as Record<string, string[]>;
      const input = row.d.input as SolverInput;
      const names = namesOf(planning, lessonPosts, input);
      const result = row.d.result as SolverResult | null;
      const lessons = new Map(input.lessons.map((l) => [l.id, l]));
      const subjects = new Map(planning.posts.map((p) => [p.subjectId, p.subjectName]));
      const postSubjects = new Map(planning.posts.map((p) => [p.teachingId, p.subjectName]));
      // Posts at the same time in a class (religion and its alternative) name every subject.
      const subjectOf = (lessonId: string, subjectId: string) => {
        const names = [
          ...new Set(
            (lessonPosts[lessonId] ?? []).flatMap((t) => {
              const name = postSubjects.get(t);
              return name ? [name] : [];
            }),
          ),
        ];
        return names.length > 0 ? names.join(' / ') : (subjects.get(subjectId) ?? 'Materia');
      };
      const rooms = new Map(planning.rooms.map((r) => [r.id, r.name]));
      const locked = row.d.locked as DraftHour[];
      const isLocked = new Set(locked.map((h) => `${h.classId}|${h.day}|${h.slot}`));
      return {
        ...summaryOf(row.d, row.by),
        setup: (result?.setup ?? []).map((p) => describeSetup(p, names)),
        violations: (result?.violations ?? []).map((v) => describeViolation(v, names)),
        error: row.d.error,
        placements: (result?.placements ?? []).flatMap((p) => {
          const lesson = lessons.get(p.lessonId);
          if (!lesson) return [];
          return [
            {
              day: p.day,
              slot: p.slot,
              classGroupId: lesson.classId,
              className: names.classOf(lesson.classId),
              subjectName: subjectOf(p.lessonId, lesson.subjectId),
              teachingIds: lessonPosts[p.lessonId] ?? [],
              teachers: lesson.teacherIds.map((t) => ({ id: t, name: names.teacherOf(t) })),
              roomId: p.roomId,
              roomName: p.roomId ? (rooms.get(p.roomId) ?? 'Aula') : null,
              locked: isLocked.has(`${lesson.classId}|${p.day}|${p.slot}`),
            },
          ];
        }),
        locked: locked.map((h) => ({ classGroupId: h.classId, day: h.day, slot: h.slot })),
        wishOutcomes: result
          ? input.teachers
              .map((t) => ({
                teacherId: t.id,
                teacherName: names.teacherOf(t.id),
                outcomes: outcomesIn(input, result.placements, t.id, names.classOf),
              }))
              .filter((t) => t.outcomes.length > 0)
              .sort((a, b) => a.teacherName.localeCompare(b.teacherName, 'it'))
          : [],
      };
    });
  }

  /**
   * The draft becomes the timetable in force of its classes from a date: their hours still open
   * that day end the day before, the new ones start that day. The history of the timetable stays.
   */
  publish(ctx: SchoolContext, id: string, input: PublishTimetableDraft): Promise<CreatedResponse> {
    requirePresidenza(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [draft] = await tx
        .select({ d: timetableDrafts, year: schoolYears })
        .from(timetableDrafts)
        .innerJoin(schoolYears, eq(schoolYears.id, timetableDrafts.schoolYearId))
        .where(eq(timetableDrafts.id, id))
        .for('update', { of: timetableDrafts });
      if (!draft) throw notFound('draft_not_found', 'Bozza inesistente.');
      const result = draft.d.result as SolverResult | null;
      if (draft.d.status !== 'done' || !result)
        throw unprocessable('draft_not_ready', 'La bozza non è ancora stata generata.');
      if (!result.ok)
        throw unprocessable(
          'draft_not_valid',
          'La bozza viola delle regole rigide: correggi i dati e generane un’altra.',
        );
      if (draft.d.publishedFrom)
        throw unprocessable('already_published', 'La bozza è già stata pubblicata.');
      if (input.validFrom < draft.year.startsOn || input.validFrom > draft.year.endsOn)
        throw badRequest('outside_school_year', 'La data deve stare dentro l’anno scolastico.');

      const solverInput = draft.d.input as SolverInput;
      const lessonPosts = draft.d.lessonPosts as Record<string, string[]>;
      const classOf = new Map(solverInput.lessons.map((l) => [l.id, l.classId]));
      const classIds = [...new Set(solverInput.lessons.map((l) => l.classId))];
      const open = await tx
        .select({ id: timetableEntries.id, validFrom: timetableEntries.validFrom })
        .from(timetableEntries)
        .where(
          and(
            inArray(timetableEntries.classGroupId, classIds),
            or(isNull(timetableEntries.validTo), gte(timetableEntries.validTo, input.validFrom)),
          ),
        );
      if (open.some((e) => e.validFrom >= input.validFrom))
        throw unprocessable(
          'timetable_starts_later',
          'Una classe ha già un orario che comincia da quella data o dopo: scegli una data successiva.',
        );
      // Classes left out of the draft keep their timetable: their teachers must be free there.
      const elsewhere = await tx
        .select({
          teacherId: teachings.teacherId,
          weekday: timetableEntries.weekday,
          slot: timetableEntries.slot,
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .where(
          and(
            notInArray(timetableEntries.classGroupId, classIds),
            or(isNull(timetableEntries.validTo), gte(timetableEntries.validTo, input.validFrom)),
          ),
        );
      const busy = new Set(elsewhere.map((e) => `${e.teacherId}|${e.weekday}|${e.slot}`));
      const lessons = new Map(solverInput.lessons.map((l) => [l.id, l]));
      const clash = result.placements.find((p) =>
        lessons.get(p.lessonId)?.teacherIds.some((t) => busy.has(`${t}|${p.day}|${p.slot}`)),
      );
      if (clash)
        throw unprocessable(
          'teacher_busy_elsewhere',
          'Un docente della bozza ha già lezione alla stessa ora in una classe rimasta fuori dal generatore.',
        );
      const dayBefore = addDays(input.validFrom, -1);
      if (open.length > 0)
        await tx
          .update(timetableEntries)
          .set({ validTo: dayBefore })
          .where(
            and(
              inArray(
                timetableEntries.id,
                open.map((e) => e.id),
              ),
              lte(timetableEntries.validFrom, dayBefore),
            ),
          );
      const rows = result.placements.flatMap((p) =>
        (lessonPosts[p.lessonId] ?? []).map((teachingId) => ({
          id: newId('timetableEntry'),
          schoolId: ctx.schoolId,
          classGroupId: classOf.get(p.lessonId) as string,
          teachingId,
          weekday: p.day,
          slot: p.slot,
          validFrom: input.validFrom,
          validTo: draft.year.endsOn,
        })),
      );
      for (let i = 0; i < rows.length; i += 500)
        await tx.insert(timetableEntries).values(rows.slice(i, i + 500));
      await tx
        .update(timetableDrafts)
        .set({ publishedFrom: input.validFrom, publishedBy: ctx.userId })
        .where(eq(timetableDrafts.id, id));
      return {
        result: { id },
        record: {
          action: 'timetable_draft.publish',
          targetId: id,
          details: { validFrom: input.validFrom, ended: open.length, entries: rows.length },
        },
      };
    });
  }
}

/** The input of a new draft from today's data of the year, or why it cannot be asked yet. */
async function prepareDraft(tx: Tx, schoolYearId: string, seed: number, iterations: number) {
  const planning = await readPlanning(tx, schoolYearId);
  const prepared = prepareFrom(planning, { seed, iterations });
  if (!prepared)
    throw unprocessable(
      'settings_required',
      'Prima imposta la settimana della scuola per il generatore dell’orario.',
    );
  if (prepared.problems.length > 0)
    throw unprocessable(
      'data_incomplete',
      `Completa prima i dati del generatore (${prepared.problems.length} da sistemare).`,
    );
  return { planning, prepared };
}

/** A generated draft, locked for the change. */
async function readyDraft(tx: Tx, id: string): Promise<DraftRow> {
  const [draft] = await tx
    .select()
    .from(timetableDrafts)
    .where(eq(timetableDrafts.id, id))
    .for('update');
  if (!draft) throw notFound('draft_not_found', 'Bozza inesistente.');
  if (draft.status !== 'done' || !draft.result)
    throw unprocessable('draft_not_ready', 'La bozza non è ancora stata generata.');
  return draft;
}

function requirePresidenza(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'presidenza'))
    throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
}

function summaryOf(d: DraftRow, requestedByName: string): TimetableDraftSummary {
  const result = d.result as SolverResult | null;
  return {
    id: d.id,
    status: d.status,
    seed: d.seed,
    iterations: d.iterations,
    requestedByName,
    createdAt: d.createdAt.toISOString(),
    finishedAt: d.finishedAt?.toISOString() ?? null,
    ok: result ? result.ok : null,
    costs: result ? result.costs : null,
    violationCount: result?.violations.length ?? 0,
    publishedFrom: d.publishedFrom,
    basedOnId: d.basedOn,
    editedAt: d.editedAt?.toISOString() ?? null,
    wishes: result
      ? {
          ...wishTally(d.input as SolverInput, result.placements),
          considered: (d.input as SolverInput).respectWishes,
        }
      : null,
  };
}
