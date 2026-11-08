import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  MyTimetableWishes,
  SaveMyTimetableWishes,
  WishOutcome,
} from '@registro/contracts';
import {
  classGroups,
  type TenantTransaction,
  teacherTimetableTerms,
  teachings,
  timetableDrafts,
  timetableSettings,
} from '@registro/db';
import {
  describeWish,
  describeWishReason,
  hasWishes,
  newId,
  type Placement,
  type SolverInput,
  type SolverResult,
  teacherTermsProblem,
  weekSlotsOf,
  wishesProblem,
  wishOutcomes,
  wishWindow,
} from '@registro/domain';
import { and, desc, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { rulesOf, TERMS_PROBLEMS, WISHES_PROBLEMS, yearOf } from './timetable-planning.service';

/**
 * The teachers' own wishes (desiderata) for the timetable (ORA-5): a teacher writes them while the
 * school takes them, until the deadline the presidenza set, and sees which ones the published
 * timetable met and why not. The hours away stay with the office.
 */
@Injectable()
export class TimetableWishesService {
  constructor(private readonly actions: SchoolActions) {}

  mine(ctx: SchoolContext, schoolYearId: string): Promise<MyTimetableWishes> {
    requireTeacher(ctx);
    return this.actions.read(ctx, async (tx) => {
      await yearOf(tx, schoolYearId);
      const [settings] = await tx
        .select()
        .from(timetableSettings)
        .where(eq(timetableSettings.schoolYearId, schoolYearId));
      const [terms] = await tx
        .select()
        .from(teacherTimetableTerms)
        .where(
          and(
            eq(teacherTimetableTerms.schoolYearId, schoolYearId),
            eq(teacherTimetableTerms.teacherId, ctx.userId),
          ),
        );
      const rules = settings ? rulesOf(settings) : null;
      const window = rules ? wishWindow(rules, todayInItaly()) : null;
      return {
        schoolYearId,
        accepts: rules?.acceptsWishes ?? false,
        open: window?.open ?? false,
        deadline: rules?.deadline ?? null,
        kinds: rules ? [...rules.kinds] : [],
        minFreeDays: rules?.minFreeDays ?? 1,
        week: settings
          ? {
              days: settings.days,
              slots: Math.max(...settings.days.map((d) => weekSlotsOf(settings, d))),
            }
          : null,
        wishes:
          terms && hasWishes(terms)
            ? {
                freeDayAmong: terms.freeDayAmong,
                startFrom: terms.startFrom,
                endBy: terms.endBy,
                sentAt: terms.wishesSentAt?.toISOString() ?? null,
              }
            : null,
        published: await publishedOutcomes(tx, schoolYearId, ctx.userId),
      };
    });
  }

  save(ctx: SchoolContext, input: SaveMyTimetableWishes): Promise<CreatedResponse> {
    requireTeacher(ctx);
    return this.actions.write(ctx, async (tx) => {
      await yearOf(tx, input.schoolYearId);
      const [week] = await tx
        .select()
        .from(timetableSettings)
        .where(eq(timetableSettings.schoolYearId, input.schoolYearId));
      const rules = week ? rulesOf(week) : null;
      const window = rules ? wishWindow(rules, todayInItaly()) : null;
      if (!week || !rules || !window?.open)
        throw unprocessable(
          window && !window.open && window.reason === 'closed'
            ? 'wishes_closed'
            : 'wishes_not_accepted',
          window && !window.open && window.reason === 'closed'
            ? 'La scadenza per i desiderata è passata: chiedi alla presidenza.'
            : 'Quest’anno la scuola non accoglie i desiderata per l’orario.',
        );
      const posts = await tx
        .select({ id: teachings.id })
        .from(teachings)
        .where(
          and(
            eq(teachings.schoolYearId, input.schoolYearId),
            eq(teachings.teacherId, ctx.userId),
            ne(teachings.kind, 'support'),
          ),
        )
        .limit(1);
      if (posts.length === 0)
        throw unprocessable(
          'no_teaching_post',
          'Non hai cattedre che entrano nell’orario di quest’anno.',
        );
      const wishes = {
        freeDayAmong: [...new Set(input.freeDayAmong)].sort((a, b) => a - b),
        startFrom: input.startFrom,
        endBy: input.endBy,
      };
      const terms = teacherTermsProblem({ ...wishes, unavailable: [], maxPerDay: null }, week);
      if (terms) throw badRequest(terms, TERMS_PROBLEMS[terms]);
      const problem = wishesProblem(wishes, rules);
      if (problem) throw badRequest(problem, WISHES_PROBLEMS[problem]);
      const values = {
        ...wishes,
        wishesSentAt: hasWishes(wishes) ? new Date() : null,
        updatedBy: ctx.userId,
        updatedAt: new Date(),
      };
      const [row] = await tx
        .insert(teacherTimetableTerms)
        .values({
          id: newId('teacherTimetableTerms'),
          schoolId: ctx.schoolId,
          schoolYearId: input.schoolYearId,
          teacherId: ctx.userId,
          ...values,
        })
        .onConflictDoUpdate({
          target: [
            teacherTimetableTerms.schoolId,
            teacherTimetableTerms.schoolYearId,
            teacherTimetableTerms.teacherId,
          ],
          // The hours away and the daily maximum are the office's: untouched here.
          set: values,
        })
        .returning({ id: teacherTimetableTerms.id });
      const id = row?.id ?? '';
      return {
        result: { id },
        record: {
          action: 'teacher_timetable_terms.wishes',
          targetId: ctx.userId,
          details: { schoolYearId: input.schoolYearId, ...wishes },
        },
      };
    });
  }
}

function requireTeacher(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'teaching'))
    throw forbidden('role_required', 'I desiderata per l’orario li scrivono i docenti.');
}

/** A teacher's wishes in a draft, in Italian. */
export function outcomesIn(
  input: SolverInput,
  placements: readonly Placement[],
  teacherId: string,
  classOf: (id: string) => string,
): WishOutcome[] {
  return wishOutcomes(input, placements, teacherId).map((o) => ({
    kind: o.kind,
    label: describeWish(o),
    met: o.met,
    reason: o.reason ? describeWishReason(o.reason, { classOf }) : null,
  }));
}

/** The latest published draft of the year and the teacher's wishes in it. */
async function publishedOutcomes(
  tx: TenantTransaction,
  schoolYearId: string,
  teacherId: string,
): Promise<MyTimetableWishes['published']> {
  const [draft] = await tx
    .select()
    .from(timetableDrafts)
    .where(
      and(eq(timetableDrafts.schoolYearId, schoolYearId), isNotNull(timetableDrafts.publishedFrom)),
    )
    .orderBy(desc(timetableDrafts.publishedFrom), desc(timetableDrafts.createdAt))
    .limit(1);
  const result = draft?.result as SolverResult | null | undefined;
  if (!draft?.publishedFrom || !result) return null;
  const input = draft.input as SolverInput;
  const classIds = [...new Set(input.lessons.map((l) => l.classId))];
  const classes = classIds.length
    ? await tx
        .select({ id: classGroups.id, level: classGroups.level, section: classGroups.section })
        .from(classGroups)
        .where(inArray(classGroups.id, classIds))
    : [];
  const names = new Map(classes.map((c) => [c.id, `${c.level}ª ${c.section}`]));
  return {
    draftId: draft.id,
    publishedFrom: draft.publishedFrom,
    outcomes: outcomesIn(input, result.placements, teacherId, (id) => names.get(id) ?? 'Classe'),
  };
}
