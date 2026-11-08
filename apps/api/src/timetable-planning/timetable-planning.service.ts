import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  SaveTeacherTerms,
  SaveTeachingLoad,
  SaveTimetableParallelSet,
  SaveTimetableSettings,
  TimetablePlanning,
  TimetableWeights,
  UpdateTimetableParallelSet,
} from '@registro/contracts';
import {
  classGroups,
  memberships,
  resources,
  schoolYears,
  studyGroups,
  subjects,
  type TenantTransaction,
  teacherTimetableTerms,
  teachingLoads,
  teachings,
  timetableParallelSets,
  timetableSettings,
  users,
} from '@registro/db';
import {
  classHoursOf,
  hasWishes,
  newId,
  type ParallelSetProblem,
  parallelSetProblem,
  type TeacherTermsProblem,
  type TeachingLoadProblem,
  teacherTermsProblem,
  teachingLoadProblem,
  type WeekSettingsProblem,
  type Wishes,
  type WishesProblem,
  type WishKind,
  type WishRulesProblem,
  weekSettingsProblem,
  wishesProblem,
  wishRulesProblem,
} from '@registro/domain';
import { and, asc, eq, inArray, isNull, ne } from 'drizzle-orm';
import { ADMIN_ROLES, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { readiness } from './prepare';

const WEEK_PROBLEMS: Record<WeekSettingsProblem, string> = {
  no_days: 'Indica almeno un giorno di scuola.',
  bad_day: 'I giorni vanno dal lunedì (1) al sabato (6).',
  duplicate_day: 'Un giorno compare due volte.',
  bad_morning: 'Le ore del mattino vanno da 1 a 8.',
  afternoon_outside_week: 'Un pomeriggio cade in un giorno senza scuola.',
  afternoon_without_slots: 'Indica quante ore ha il pomeriggio.',
  slots_without_afternoon: 'Ci sono ore del pomeriggio ma nessun giorno con il pomeriggio.',
  too_many_slots: 'Mattino e pomeriggio insieme non superano le 12 ore.',
};

const LOAD_PROBLEMS: Record<TeachingLoadProblem, string> = {
  bad_hours: 'Le ore settimanali vanno da 1 a 40.',
  bad_block: 'Il blocco è di 1, 2 o 3 ore.',
  bad_max_per_day: 'Il massimo di ore al giorno va da 1 a 8.',
  block_over_max: 'Il blocco non può superare il massimo di ore al giorno.',
};

export const TERMS_PROBLEMS: Record<TeacherTermsProblem, string> = {
  unavailable_outside_week: 'Un’ora indicata non c’è nella settimana della scuola.',
  duplicate_unavailable: 'Un’ora è indicata due volte.',
  bad_max_per_day: 'Il massimo di ore al giorno va da 1 a 8.',
  free_day_outside_week: 'Il giorno libero va scelto fra i giorni di scuola.',
  bad_start: 'L’ora di ingresso non c’è nella giornata della scuola.',
  bad_end: 'L’ora di uscita non c’è nella giornata della scuola.',
  start_after_end: 'L’ora di ingresso viene dopo quella di uscita.',
  no_hours_left: 'Il docente non avrebbe nessuna ora disponibile.',
};

const WISH_RULES_PROBLEMS: Record<WishRulesProblem, string> = {
  no_kinds: 'Indica almeno un tipo di desiderata che la scuola accoglie.',
  duplicate_kind: 'Un tipo di desiderata compare due volte.',
  bad_min_free_days: 'Il giorno libero si sceglie fra un numero di giorni che la settimana ha.',
};

export const WISHES_PROBLEMS: Record<WishesProblem, string> = {
  kind_not_accepted: 'La scuola non accoglie questo tipo di desiderata.',
  too_few_free_days: 'Il giorno libero va scelto fra più giorni, come ha deciso la scuola.',
};

const PARALLEL_PROBLEMS: Record<ParallelSetProblem, string> = {
  too_few_posts: 'Scegli almeno due cattedre da tenere alla stessa ora.',
  post_not_found: 'Una cattedra indicata non c’è nell’anno scolastico.',
  support_post: 'Il sostegno segue gli studenti: non entra nelle lezioni contemporanee.',
  codocent_post:
    'Una compresenza segue la sua cattedra curricolare: scegli la cattedra curricolare.',
  post_in_other_set: 'Una cattedra è già in un altro gruppo di lezioni contemporanee.',
};

/** Rooms a lesson may need: not devices nor other resources. */
const ROOM_KINDS = ['lab', 'gym', 'room'] as const;

/**
 * The data of the timetable generator (ORA-2): the school week, the weekly load of each teaching
 * post, the hours away and the wishes of the teachers. Prepared by the office and the presidenza;
 * nothing here touches the timetable in force.
 */
@Injectable()
export class TimetablePlanningService {
  constructor(private readonly actions: SchoolActions) {}

  planning(ctx: SchoolContext, schoolYearId: string): Promise<TimetablePlanning> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      await yearOf(tx, schoolYearId);
      const planning = await readPlanning(tx, schoolYearId);
      return { ...planning, problems: readiness(planning) };
    });
  }

  saveSettings(ctx: SchoolContext, input: SaveTimetableSettings): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const problem = weekSettingsProblem(input);
    if (problem) throw badRequest(problem, WEEK_PROBLEMS[problem]);
    const wishRules = wishRulesProblem(
      {
        acceptsWishes: input.acceptsWishes,
        deadline: input.wishesDeadline,
        kinds: input.wishKinds,
        minFreeDays: input.wishesMinFreeDays,
      },
      input.days.length,
    );
    if (wishRules) throw badRequest(wishRules, WISH_RULES_PROBLEMS[wishRules]);
    return this.actions.write(ctx, async (tx) => {
      await yearOf(tx, input.schoolYearId);
      const values = {
        days: [...input.days].sort((a, b) => a - b),
        morningSlots: input.morningSlots,
        afternoonDays: [...input.afternoonDays].sort((a, b) => a - b),
        afternoonSlots: input.afternoonSlots,
        profile: input.profile,
        acceptsWishes: input.acceptsWishes,
        wishesDeadline: input.wishesDeadline,
        wishKinds: input.wishKinds,
        wishesMinFreeDays: input.wishesMinFreeDays,
        weights: input.weights ?? null,
        updatedBy: ctx.userId,
        updatedAt: new Date(),
      };
      const [row] = await tx
        .insert(timetableSettings)
        .values({
          id: newId('timetableSettings'),
          schoolId: ctx.schoolId,
          schoolYearId: input.schoolYearId,
          ...values,
        })
        .onConflictDoUpdate({
          target: [timetableSettings.schoolId, timetableSettings.schoolYearId],
          set: values,
        })
        .returning({ id: timetableSettings.id });
      const id = row?.id ?? '';
      return {
        result: { id },
        record: { action: 'timetable_settings.save', targetId: id, details: input },
      };
    });
  }

  saveLoad(
    ctx: SchoolContext,
    teachingId: string,
    input: SaveTeachingLoad,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const problem = teachingLoadProblem(input);
    if (problem) throw badRequest(problem, LOAD_PROBLEMS[problem]);
    return this.actions.write(ctx, async (tx) => {
      const [post] = await tx
        .select({ kind: teachings.kind })
        .from(teachings)
        .where(eq(teachings.id, teachingId));
      if (!post) throw notFound('teaching_not_found', 'Cattedra inesistente.');
      if (post.kind === 'support')
        throw unprocessable(
          'support_not_generated',
          'Il sostegno segue gli studenti: non entra nel generatore dell’orario.',
        );
      const roomIds = [...new Set(input.roomIds)];
      if (roomIds.length > 0) {
        const found = await tx
          .select({ id: resources.id })
          .from(resources)
          .where(
            and(
              inArray(resources.id, roomIds),
              isNull(resources.cancelledAt),
              inArray(resources.kind, [...ROOM_KINDS]),
            ),
          );
        if (found.length !== roomIds.length)
          throw badRequest('room_not_found', 'Un’aula indicata non esiste o non è un’aula.');
      }
      const values = {
        weeklyHours: input.weeklyHours,
        blockSize: input.blockSize,
        maxPerDay: input.maxPerDay,
        roomIds,
        updatedBy: ctx.userId,
        updatedAt: new Date(),
      };
      const [row] = await tx
        .insert(teachingLoads)
        .values({ id: newId('teachingLoad'), schoolId: ctx.schoolId, teachingId, ...values })
        .onConflictDoUpdate({
          target: [teachingLoads.schoolId, teachingLoads.teachingId],
          set: values,
        })
        .returning({ id: teachingLoads.id });
      const id = row?.id ?? '';
      return {
        result: { id },
        record: { action: 'teaching_load.save', targetId: teachingId, details: input },
      };
    });
  }

  saveTeacherTerms(
    ctx: SchoolContext,
    teacherId: string,
    input: SaveTeacherTerms,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await yearOf(tx, input.schoolYearId);
      const [week] = await tx
        .select()
        .from(timetableSettings)
        .where(eq(timetableSettings.schoolYearId, input.schoolYearId));
      if (!week)
        throw unprocessable(
          'settings_required',
          'Prima imposta la settimana della scuola per il generatore dell’orario.',
        );
      const teacher = await tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, teacherId),
            inArray(memberships.role, ['teacher', 'class_coordinator']),
          ),
        );
      if (teacher.length === 0)
        throw badRequest(
          'not_a_teacher',
          'La persona non ha il ruolo di docente in questa scuola.',
        );
      const problem = teacherTermsProblem(input, week);
      if (problem) throw badRequest(problem, TERMS_PROBLEMS[problem]);
      // Only the wishes the office adds or changes must follow the school's current rules: a kind
      // the school stopped taking, or a free day among fewer days than it now asks, already stays
      // out of new drafts, and must not block saving the hours away or the daily maximum.
      const [stored] = await tx
        .select({
          freeDayAmong: teacherTimetableTerms.freeDayAmong,
          startFrom: teacherTimetableTerms.startFrom,
          endBy: teacherTimetableTerms.endBy,
        })
        .from(teacherTimetableTerms)
        .where(
          and(
            eq(teacherTimetableTerms.schoolYearId, input.schoolYearId),
            eq(teacherTimetableTerms.teacherId, teacherId),
          ),
        );
      const wishes = wishesProblem(changedWishes(input, stored), rulesOf(week));
      if (wishes) throw badRequest(wishes, WISHES_PROBLEMS[wishes]);
      const values = {
        unavailable: input.unavailable,
        maxPerDay: input.maxPerDay,
        freeDayAmong: [...new Set(input.freeDayAmong)].sort((a, b) => a - b),
        startFrom: input.startFrom,
        endBy: input.endBy,
        wishesSentAt: hasWishes(input) ? new Date() : null,
        updatedBy: ctx.userId,
        updatedAt: new Date(),
      };
      const [row] = await tx
        .insert(teacherTimetableTerms)
        .values({
          id: newId('teacherTimetableTerms'),
          schoolId: ctx.schoolId,
          schoolYearId: input.schoolYearId,
          teacherId,
          ...values,
        })
        .onConflictDoUpdate({
          target: [
            teacherTimetableTerms.schoolId,
            teacherTimetableTerms.schoolYearId,
            teacherTimetableTerms.teacherId,
          ],
          set: values,
        })
        .returning({ id: teacherTimetableTerms.id });
      const id = row?.id ?? '';
      return {
        result: { id },
        record: { action: 'teacher_timetable_terms.save', targetId: teacherId, details: input },
      };
    });
  }

  /** A set of posts held at the same hours (ORA-6), for the presidenza. */
  createParallelSet(ctx: SchoolContext, input: SaveTimetableParallelSet): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await yearOf(tx, input.schoolYearId);
      const teachingIds = await checkParallelPosts(tx, input.schoolYearId, input.teachingIds, null);
      const id = newId('timetableParallelSet');
      await tx.insert(timetableParallelSets).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        name: input.name,
        teachingIds,
        updatedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'timetable_parallel_set.create', targetId: id, details: input },
      };
    });
  }

  updateParallelSet(
    ctx: SchoolContext,
    id: string,
    input: UpdateTimetableParallelSet,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const set = await parallelSetOf(tx, id);
      const teachingIds = await checkParallelPosts(tx, set.schoolYearId, input.teachingIds, id);
      await tx
        .update(timetableParallelSets)
        .set({ name: input.name, teachingIds, updatedBy: ctx.userId, updatedAt: new Date() })
        .where(eq(timetableParallelSets.id, id));
      return {
        result: { id },
        record: {
          action: 'timetable_parallel_set.update',
          targetId: id,
          details: { before: { name: set.name, teachingIds: set.teachingIds }, after: input },
        },
      };
    });
  }

  /** The posts of the set go back to their own hours; the row stays, archived. */
  archiveParallelSet(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await parallelSetOf(tx, id);
      await tx
        .update(timetableParallelSets)
        .set({ archivedAt: new Date(), updatedBy: ctx.userId, updatedAt: new Date() })
        .where(eq(timetableParallelSets.id, id));
      return {
        result: { id },
        record: { action: 'timetable_parallel_set.archive', targetId: id },
      };
    });
  }
}

async function parallelSetOf(tx: TenantTransaction, id: string) {
  const [set] = await tx
    .select()
    .from(timetableParallelSets)
    .where(and(eq(timetableParallelSets.id, id), isNull(timetableParallelSets.archivedAt)));
  if (!set)
    throw notFound('parallel_set_not_found', 'Gruppo di lezioni contemporanee inesistente.');
  return set;
}

/** The posts of a set, without repeats, checked against the year and the other sets. */
async function checkParallelPosts(
  tx: TenantTransaction,
  schoolYearId: string,
  ids: readonly string[],
  setId: string | null,
): Promise<string[]> {
  const teachingIds = [...new Set(ids)];
  const posts = await tx
    .select({ teachingId: teachings.id, kind: teachings.kind })
    .from(teachings)
    .where(and(inArray(teachings.id, teachingIds), eq(teachings.schoolYearId, schoolYearId)));
  const others = await tx
    .select({ teachingIds: timetableParallelSets.teachingIds })
    .from(timetableParallelSets)
    .where(
      and(
        eq(timetableParallelSets.schoolYearId, schoolYearId),
        isNull(timetableParallelSets.archivedAt),
        ...(setId ? [ne(timetableParallelSets.id, setId)] : []),
      ),
    );
  const problem = parallelSetProblem(
    teachingIds,
    posts,
    others.flatMap((o) => o.teachingIds),
  );
  if (problem) throw badRequest(problem, PARALLEL_PROBLEMS[problem]);
  return teachingIds;
}

/** The wishes of `next` that differ from the stored ones; the unchanged ones are left out. */
function changedWishes(next: Wishes, stored: Wishes | undefined): Wishes {
  const sameDays =
    stored !== undefined &&
    [...new Set(next.freeDayAmong)].sort((a, b) => a - b).join() ===
      [...new Set(stored.freeDayAmong)].sort((a, b) => a - b).join();
  return {
    freeDayAmong: sameDays ? [] : next.freeDayAmong,
    startFrom: stored !== undefined && stored.startFrom === next.startFrom ? null : next.startFrom,
    endBy: stored !== undefined && stored.endBy === next.endBy ? null : next.endBy,
  };
}

/** The school's rules for the wishes, from its timetable settings. */
export function rulesOf(s: typeof timetableSettings.$inferSelect) {
  return {
    acceptsWishes: s.acceptsWishes,
    deadline: s.wishesDeadline,
    kinds: s.wishKinds as WishKind[],
    minFreeDays: s.wishesMinFreeDays,
  };
}

export async function yearOf(tx: TenantTransaction, id: string) {
  const [year] = await tx
    .select({ id: schoolYears.id })
    .from(schoolYears)
    .where(eq(schoolYears.id, id));
  if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
  return year;
}

/** The data of the generator for a year, as the API shows it. */
export async function readPlanning(
  tx: TenantTransaction,
  schoolYearId: string,
): Promise<Omit<TimetablePlanning, 'problems'>> {
  const [settings] = await tx
    .select({ s: timetableSettings, by: users.displayName })
    .from(timetableSettings)
    .innerJoin(users, eq(users.id, timetableSettings.updatedBy))
    .where(eq(timetableSettings.schoolYearId, schoolYearId));
  const posts = await tx
    .select({
      teachingId: teachings.id,
      kind: teachings.kind,
      classGroupId: teachings.classGroupId,
      level: classGroups.level,
      section: classGroups.section,
      subjectId: teachings.subjectId,
      subjectName: subjects.name,
      teacherId: teachings.teacherId,
      teacherName: users.displayName,
      studyGroupId: teachings.studyGroupId,
      studyGroupName: studyGroups.name,
      load: teachingLoads,
    })
    .from(teachings)
    .innerJoin(classGroups, eq(classGroups.id, teachings.classGroupId))
    .leftJoin(studyGroups, eq(studyGroups.id, teachings.studyGroupId))
    .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
    .innerJoin(users, eq(users.id, teachings.teacherId))
    .leftJoin(teachingLoads, eq(teachingLoads.teachingId, teachings.id))
    .where(and(eq(teachings.schoolYearId, schoolYearId), ne(teachings.kind, 'support')))
    .orderBy(asc(classGroups.level), asc(classGroups.section), asc(subjects.name));
  const terms = await tx
    .select({ t: teacherTimetableTerms, name: users.displayName })
    .from(teacherTimetableTerms)
    .innerJoin(users, eq(users.id, teacherTimetableTerms.teacherId))
    .where(eq(teacherTimetableTerms.schoolYearId, schoolYearId));
  const rooms = await tx
    .select({ id: resources.id, kind: resources.kind, name: resources.name })
    .from(resources)
    .where(and(isNull(resources.cancelledAt), inArray(resources.kind, [...ROOM_KINDS])))
    .orderBy(asc(resources.name));
  const sets = await tx
    .select({ s: timetableParallelSets, by: users.displayName })
    .from(timetableParallelSets)
    .innerJoin(users, eq(users.id, timetableParallelSets.updatedBy))
    .where(
      and(
        eq(timetableParallelSets.schoolYearId, schoolYearId),
        isNull(timetableParallelSets.archivedAt),
      ),
    )
    .orderBy(asc(timetableParallelSets.name));
  const parallelSets = sets.map(({ s, by }) => ({
    id: s.id,
    name: s.name,
    teachingIds: s.teachingIds,
    updatedAt: s.updatedAt.toISOString(),
    updatedByName: by,
  }));

  const teachers = new Map<string, string>();
  for (const p of posts) teachers.set(p.teacherId, p.teacherName);
  for (const t of terms) teachers.set(t.t.teacherId, t.name);
  const termsOf = new Map(terms.map((t) => [t.t.teacherId, t.t]));
  const classHours = new Map<string, { classGroupId: string; className: string; hours: number }>();
  const named = posts.map(({ level, section, ...p }) => ({
    ...p,
    className: `${level}ª ${section}`,
  }));
  // Co-teaching hours are inside those of the curricular post; posts at the same time count once.
  const hoursOf = classHoursOf(named, parallelSets);
  for (const p of named)
    classHours.set(p.classGroupId, {
      classGroupId: p.classGroupId,
      className: p.className,
      hours: hoursOf.get(p.classGroupId) ?? 0,
    });

  return {
    schoolYearId,
    settings: settings
      ? {
          id: settings.s.id,
          days: settings.s.days,
          morningSlots: settings.s.morningSlots,
          afternoonDays: settings.s.afternoonDays,
          afternoonSlots: settings.s.afternoonSlots,
          profile: settings.s.profile,
          acceptsWishes: settings.s.acceptsWishes,
          wishesDeadline: settings.s.wishesDeadline,
          wishKinds: settings.s.wishKinds as WishKind[],
          wishesMinFreeDays: settings.s.wishesMinFreeDays,
          weights: (settings.s.weights as TimetableWeights | null) ?? null,
          updatedAt: settings.s.updatedAt.toISOString(),
          updatedByName: settings.by,
        }
      : null,
    posts: named.map(({ load, ...p }) => ({
      ...p,
      load: load
        ? {
            weeklyHours: load.weeklyHours,
            blockSize: load.blockSize,
            maxPerDay: load.maxPerDay,
            roomIds: load.roomIds,
          }
        : null,
    })),
    teachers: [...teachers]
      .map(([teacherId, name]) => {
        const t = termsOf.get(teacherId);
        return {
          teacherId,
          name,
          terms: t
            ? {
                unavailable: t.unavailable as { day: number; slot: number }[],
                maxPerDay: t.maxPerDay,
                freeDayAmong: t.freeDayAmong,
                startFrom: t.startFrom,
                endBy: t.endBy,
                wishesSentAt: t.wishesSentAt?.toISOString() ?? null,
              }
            : null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'it')),
    rooms,
    parallelSets,
    classHours: [...classHours.values()],
  };
}
