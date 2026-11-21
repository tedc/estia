import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ClassJudgements,
  CreatedResponse,
  CreateGradeJudgement,
  GradeJudgement,
  JudgementTrendView,
  StudentJudgements,
} from '@registro/contracts';
import { enrollments, gradeJudgements, subjects, type TenantTransaction } from '@registro/db';
import {
  type FamilyJudgementVisibility,
  familySeesJudgement,
  judgementKeys,
  judgementTrend,
  newId,
  parseJudgement,
  type SchoolLevelRules,
} from '@registro/domain';
import { and, asc, eq } from 'drizzle-orm';
import {
  classOfStudent,
  mayAnnulOthersActs,
  relationToStudent,
  requireClassRegisterAccess,
  requireClassRegisterWrite,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { familyOf, notify } from '../common/notify';
import { classRulesOf } from '../level-rules/level-rules';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

type Row = typeof gradeJudgements.$inferSelect;

/** What the screens need of the rules of a class: how tests are evaluated and with what. */
interface DailyRules {
  dailyEvaluation: SchoolLevelRules['dailyEvaluation'];
  scale: readonly string[];
  familyDailyJudgements: FamilyJudgementVisibility;
}

const NO_RULES: DailyRules = { dailyEvaluation: 'none', scale: [], familyDailyJudgements: 'none' };

async function dailyRulesOf(tx: TenantTransaction, classGroupId: string | null) {
  const found = classGroupId ? await classRulesOf(tx, classGroupId) : null;
  if (!found) return NO_RULES;
  return {
    dailyEvaluation: found.rules.dailyEvaluation,
    scale: found.rules.dailyJudgementScale,
    familyDailyJudgements: found.rules.familyDailyJudgements,
  };
}

function choices(scale: readonly string[]) {
  const keys = judgementKeys(scale);
  return scale.map((judgement, i) => ({ judgement, key: keys[i] ?? '' }));
}

export function toGradeJudgement(row: Row): GradeJudgement {
  return {
    id: row.id,
    studentId: row.studentId,
    subjectId: row.subjectId,
    teacherId: row.teacherId,
    date: row.date,
    kind: row.kind,
    judgement: row.judgement,
    rank: row.rank,
    scaleSize: row.scaleSize,
    comment: row.comment,
    visibleToFamily: row.visibleToFamily,
    cancellation: cancellationOf(row),
  };
}

/** The trend of the judgements that count (never the cancelled ones), with no mean. */
function trendOf(judgements: readonly GradeJudgement[], scaleSize: number): JudgementTrendView {
  const counted = judgements.filter((j) => !j.cancellation);
  const trend = judgementTrend(counted, scaleSize);
  const last = [...counted].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  return {
    count: trend.count,
    latest: last?.judgement ?? null,
    direction: trend.direction,
    counts: trend.counts,
    average: null,
  };
}

/**
 * Judgements of everyday tests (ORD-8): given by the teachers of the class where its level
 * evaluates tests with judgements, cancelled with a reason like a grade, shown to the family as
 * the school chose. Every write goes to `audit_log` through `SchoolActions`.
 */
@Injectable()
export class GradeJudgementsService {
  constructor(private readonly actions: SchoolActions) {}

  ofClass(
    ctx: SchoolContext,
    classGroupId: string,
    subjectId: string | undefined,
  ): Promise<ClassJudgements> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      await requireClassRegisterAccess(tx, ctx, classGroupId, today, subjectId);
      const rules = await dailyRulesOf(tx, classGroupId);
      const rows = await tx
        .select({ judgement: gradeJudgements })
        .from(gradeJudgements)
        .innerJoin(
          enrollments,
          and(
            eq(enrollments.studentId, gradeJudgements.studentId),
            eq(enrollments.classGroupId, classGroupId),
          ),
        )
        .where(subjectId ? eq(gradeJudgements.subjectId, subjectId) : undefined)
        .orderBy(asc(gradeJudgements.date));
      const judgements = dedupe(rows.map((r) => toGradeJudgement(r.judgement)));
      const studentIds = (
        await tx
          .selectDistinct({ studentId: enrollments.studentId })
          .from(enrollments)
          .where(eq(enrollments.classGroupId, classGroupId))
      ).map((e) => e.studentId);
      return {
        classGroupId,
        dailyEvaluation: rules.dailyEvaluation,
        scale: choices(rules.scale),
        familyDailyJudgements: rules.familyDailyJudgements,
        judgements,
        students: studentIds.map((studentId) => ({
          studentId,
          trend: trendOf(
            judgements.filter((j) => j.studentId === studentId),
            rules.scale.length,
          ),
        })),
      };
    });
  }

  /** The judgement is read on the scale of the class's level: its name or its key. */
  create(ctx: SchoolContext, input: CreateGradeJudgement): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const classGroupId = await classOfStudent(tx, input.studentId, input.date);
      if (!classGroupId)
        throw badRequest(
          'student_not_enrolled',
          'Lo studente non è iscritto a una classe in quella data.',
        );
      // A judgement is an act of the teacher (SEC-7): written by who teaches or covers, or the presidenza.
      await requireClassRegisterWrite(tx, ctx, classGroupId, input.date, input.subjectId);
      const rules = await dailyRulesOf(tx, classGroupId);
      if (rules.dailyEvaluation !== 'judgements')
        throw unprocessable(
          'judgements_not_for_this_class',
          rules.dailyEvaluation === 'tenths'
            ? 'In questa classe le prove si valutano con i voti in decimi.'
            : 'In questo ordine di scuola le prove non si valutano.',
        );
      const parsed = parseJudgement(input.judgement, rules.scale);
      if (!parsed.ok)
        throw unprocessable(
          'judgement_not_in_scale',
          `Scegli un giudizio della scala: ${rules.scale.join(', ')}.`,
        );
      const id = newId('gradeJudgement');
      await tx.insert(gradeJudgements).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        subjectId: input.subjectId,
        teacherId: ctx.userId,
        date: input.date,
        kind: input.kind,
        judgement: parsed.judgement,
        rank: parsed.rank,
        scaleSize: parsed.scaleSize,
        comment: input.comment ?? null,
        visibleToFamily: input.visibleToFamily,
      });
      if (
        familySeesJudgement(rules.familyDailyJudgements, {
          visibleToFamily: input.visibleToFamily,
          cancelled: false,
        })
      )
        await notify(tx, ctx.userId, ctx.schoolId, {
          kind: 'grade',
          targetId: id,
          studentId: input.studentId,
          userIds: await familyOf(tx, [input.studentId], input.date),
        });
      return {
        result: { id },
        record: {
          action: 'grade_judgement.create',
          targetId: id,
          details: { studentId: input.studentId, judgement: parsed.judgement },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(gradeJudgements).where(eq(gradeJudgements.id, id));
      if (!row) throw notFound('judgement_not_found', 'Giudizio inesistente.');
      if (row.teacherId !== ctx.userId && !(await mayAnnulOthersActs(tx, ctx)))
        throw forbidden(
          'not_your_judgement',
          'Può annullare il giudizio solo chi l’ha dato, la presidenza o l’ufficio a cui la scuola lo permette.',
        );
      if (row.cancelledAt)
        throw unprocessable('judgement_already_cancelled', 'Il giudizio è già annullato.');
      await tx
        .update(gradeJudgements)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(gradeJudgements.id, id));
      return {
        result: { id },
        record: { action: 'grade_judgement.cancel', targetId: id, details: input },
      };
    });
  }

  /**
   * One student's judgements by subject. The family and the student see what the school chose
   * (all, those the teacher made visible, none) and never a cancelled one; staff see everything.
   */
  ofStudent(ctx: SchoolContext, studentId: string): Promise<StudentJudgements> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, studentId, today);
      const family = relation === 'guardian' || relation === 'self';
      const rules = await dailyRulesOf(tx, await classOfStudent(tx, studentId, today));
      const rows = (
        await tx
          .select()
          .from(gradeJudgements)
          .where(eq(gradeJudgements.studentId, studentId))
          .orderBy(asc(gradeJudgements.date))
      ).filter(
        (r) =>
          !family ||
          familySeesJudgement(rules.familyDailyJudgements, {
            visibleToFamily: r.visibleToFamily,
            cancelled: r.cancelledAt !== null,
          }),
      );
      const judgements = rows.map(toGradeJudgement);
      const names = new Map(
        (await tx.select({ id: subjects.id, name: subjects.name }).from(subjects)).map((s) => [
          s.id,
          s.name,
        ]),
      );
      const subjectIds = [...new Set(judgements.map((j) => j.subjectId))];
      return {
        studentId,
        dailyEvaluation: rules.dailyEvaluation,
        scale: choices(rules.scale),
        familyDailyJudgements: rules.familyDailyJudgements,
        subjects: subjectIds
          .map((subjectId) => {
            const own = judgements.filter((j) => j.subjectId === subjectId);
            return {
              subjectId,
              subjectName: names.get(subjectId) ?? '',
              judgements: own,
              trend: trendOf(own, rules.scale.length),
            };
          })
          .sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'it')),
      };
    });
  }
}

/** A student enrolled twice in the class (moved and back) would bring each row twice. */
function dedupe(judgements: GradeJudgement[]): GradeJudgement[] {
  const seen = new Set<string>();
  return judgements.filter((j) => (seen.has(j.id) ? false : (seen.add(j.id), true)));
}
