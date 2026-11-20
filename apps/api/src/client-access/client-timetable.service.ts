import { Injectable } from '@nestjs/common';
import type {
  ClientTimetablePlanning,
  SendTimetableDraft,
  SentTimetableDraft,
} from '@registro/contracts';
import { campuses, classGroups, schoolYears, timetableDrafts } from '@registro/db';
import {
  describeDraftHoursProblem,
  describeSetup,
  describeViolation,
  evaluateTimetable,
  newId,
  placementsFromDraftHours,
} from '@registro/domain';
import { desc, eq, inArray } from 'drizzle-orm';
import { notFound, unprocessable } from '../common/api-errors';
import { namesOf, prepareFrom, readiness } from '../timetable-planning/prepare';
import { readPlanning } from '../timetable-planning/timetable-planning.service';
import { ClientActions } from './client-actions';
import { type ClientContext, requireScope } from './client-token.guard';

/**
 * What the tool «Orario» (TOOL-1) does with the register, for the office that connected it: it
 * reads the data of a year as the register's generator does, and sends a timetable back as a
 * draft. The register checks the hours against its own data and its own rules; the draft is a
 * proposal: only the presidenza publishes it (`/timetable-generator/drafts/:id/publish`).
 */
@Injectable()
export class ClientTimetableService {
  constructor(private readonly actions: ClientActions) {}

  planning(ctx: ClientContext, schoolYearId?: string): Promise<ClientTimetablePlanning> {
    requireScope(ctx, 'timetable.read');
    return this.actions.act(ctx, async (tx) => {
      const years = await tx
        .select({ id: schoolYears.id, label: schoolYears.label })
        .from(schoolYears)
        .orderBy(desc(schoolYears.startsOn));
      const year = schoolYearId ? years.find((y) => y.id === schoolYearId) : years[0];
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const planning = await readPlanning(tx, year.id);
      const classIds = [...new Set(planning.posts.map((p) => p.classGroupId))];
      const classCampuses =
        classIds.length > 0
          ? await tx
              .select({ classGroupId: classGroups.id, campusId: classGroups.campusId })
              .from(classGroups)
              .where(inArray(classGroups.id, classIds))
          : [];
      const campusRows = await tx
        .select({ id: campuses.id, name: campuses.name })
        .from(campuses)
        .orderBy(campuses.name);
      return {
        result: {
          ...planning,
          problems: readiness(planning),
          schoolYearLabel: year.label,
          years,
          campuses: campusRows,
          classCampuses,
        },
        // No names in the trace: which year, how many posts.
        record: {
          action: 'client.timetable_planning.read',
          targetId: year.id,
          details: { posts: planning.posts.length },
        },
      };
    });
  }

  sendDraft(ctx: ClientContext, input: SendTimetableDraft): Promise<SentTimetableDraft> {
    requireScope(ctx, 'timetable_proposals.write');
    return this.actions.act(ctx, async (tx) => {
      const [year] = await tx
        .select({ id: schoolYears.id })
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const planning = await readPlanning(tx, year.id);
      const prepared = prepareFrom(planning, { seed: input.seed, iterations: input.iterations });
      if (!prepared)
        throw unprocessable(
          'timetable_settings_missing',
          'Il registro non ha ancora la settimana della scuola per quest’anno.',
        );
      const names = namesOf(planning, prepared.lessonPosts, prepared.input);
      if (prepared.problems.length > 0)
        throw unprocessable('timetable_data_incomplete', readiness(planning).join(' '));
      const hours = placementsFromDraftHours(prepared.input, prepared.lessonPosts, input.hours);
      if (!hours.ok)
        throw unprocessable(
          'draft_hours_invalid',
          [...new Set(hours.problems.map((p) => describeDraftHoursProblem(p, names)))]
            .slice(0, 10)
            .join(' '),
        );
      // The register's own check: the same rules as its generator, the rooms matched again.
      const result = evaluateTimetable(prepared.input, hours.placements);
      if (result.setup.length > 0)
        throw unprocessable(
          'draft_hours_invalid',
          result.setup.map((p) => describeSetup(p, names)).join(' '),
        );
      const id = newId('timetableDraft');
      const now = new Date();
      await tx.insert(timetableDrafts).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: year.id,
        status: 'done',
        seed: input.seed,
        iterations: input.iterations,
        input: prepared.input,
        lessonPosts: prepared.lessonPosts,
        result,
        requestedBy: ctx.userId,
        startedAt: now,
        finishedAt: now,
      });
      return {
        result: {
          id,
          ok: result.ok,
          violations: result.violations.map((v) => describeViolation(v, names)),
        },
        record: {
          action: 'client.timetable_draft.create',
          targetId: id,
          details: {
            schoolYearId: year.id,
            hours: input.hours.length,
            ok: result.ok,
            violations: result.violations.length,
          },
        },
      };
    });
  }
}
