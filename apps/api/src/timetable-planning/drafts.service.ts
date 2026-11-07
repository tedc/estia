import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  CreateTimetableDraft,
  TimetableDraft,
  TimetableDraftList,
  TimetableDraftSummary,
} from '@registro/contracts';
import { timetableDrafts, users } from '@registro/db';
import {
  describeSetup,
  describeViolation,
  newId,
  type SolverInput,
  type SolverResult,
} from '@registro/domain';
import { desc, eq } from 'drizzle-orm';
import { ADMIN_ROLES, hasCapability, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { namesOf, prepareFrom } from './prepare';
import { readPlanning } from './timetable-planning.service';

type DraftRow = typeof timetableDrafts.$inferSelect;

/**
 * Drafts of the timetable (ORA-3): the presidenza asks, the worker generates, everyone in the
 * office compares them by their costs. Nothing here touches the timetable in force.
 */
@Injectable()
export class TimetableDraftsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateTimetableDraft): Promise<CreatedResponse> {
    if (!hasCapability(ctx, 'presidenza'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    const id = newId('timetableDraft');
    const seed = input.seed ?? randomInt(0, 2_147_483_647);
    return this.actions.write(ctx, async (tx) => {
      const planning = await readPlanning(tx, input.schoolYearId);
      const prepared = prepareFrom(planning, { seed, iterations: input.iterations });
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
      const names = namesOf(planning, lessonPosts);
      const input = row.d.input as SolverInput;
      const result = row.d.result as SolverResult | null;
      const lessons = new Map(input.lessons.map((l) => [l.id, l]));
      const subjects = new Map(planning.posts.map((p) => [p.subjectId, p.subjectName]));
      const rooms = new Map(planning.rooms.map((r) => [r.id, r.name]));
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
              subjectName: subjects.get(lesson.subjectId) ?? 'Materia',
              teachingIds: lessonPosts[p.lessonId] ?? [],
              teachers: lesson.teacherIds.map((t) => ({ id: t, name: names.teacherOf(t) })),
              roomId: p.roomId,
              roomName: p.roomId ? (rooms.get(p.roomId) ?? 'Aula') : null,
            },
          ];
        }),
      };
    });
  }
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
  };
}
