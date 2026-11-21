import { Injectable } from '@nestjs/common';
import type {
  ClassAttendanceStats,
  ClassAverages,
  ClassRisk,
  GradeStats,
  SchoolStats,
  UnsignedHoursStats,
} from '@registro/contracts';
import {
  classGroups,
  enrollments,
  grades,
  lessonSignatures,
  lessons,
  noteStudents,
  notes,
  schoolYears,
  students,
  subjects,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  addDays,
  averageOfMarks,
  dropoutRisk,
  entriesOn,
  gradeDistribution,
  gradeTrend,
  mayReadDropoutRisk,
  weightedAverage,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { classDayStatus } from '../calendar/school-calendar';
import {
  hasAnyRole,
  isAdmin,
  isClassCoordinator,
  PRESIDENZA_ROLES,
  requireAnyRole,
  requireClassTeacherAccess,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound } from '../common/api-errors';
import { classRulesOf } from '../level-rules/level-rules';
import { categoriesById, noteCountsAsDisciplinary } from '../notes/note-categories.service';
import { paperSignedHours } from '../paper-register/paper-hours';
import type { SchoolContext } from '../school-context/school-context';
import { dropoutAudienceOf, riskThresholdsOf } from '../school-settings/criteria';
import { gradeSettingsOf } from '../school-settings/school-settings.service';
import { annualMinutesOf, yearValidity } from '../students/validity';

const MAX_UNSIGNED_RANGE_DAYS = 62;

/**
 * Statistics and alerts. A class's figures for its teachers and the administration; the school's
 * for the presidenza. Only register data (attendance, grades, notes): never health, religion, plans.
 */
@Injectable()
export class StatisticsService {
  constructor(private readonly actions: SchoolActions) {}

  attendance(ctx: SchoolContext, classGroupId: string): Promise<ClassAttendanceStats> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassTeacherAccess(tx, ctx, classGroupId, todayInItaly());
      const cls = await this.cls(tx, classGroupId);
      const enrolled = await this.enrolled(tx, classGroupId, todayInItaly());
      const validity = await yearValidity(
        tx,
        classGroupId,
        enrolled.map((s) => s.id),
      );
      const annual = (await annualMinutesOf(tx, cls)).minutes;
      const summary = { ok: 0, at_risk: 0, over_limit: 0, unknown: 0 };
      const rows = enrolled.map((s) => {
        const v = validity.get(s.id);
        const status = v?.status ?? 'unknown';
        summary[status]++;
        const counted = v?.countedAbsentMinutes ?? 0;
        // The student's own monte ore when there is one (TT-2), the class one otherwise.
        const own = v?.annualMinutes ?? null;
        return {
          studentId: s.id,
          givenName: s.givenName,
          familyName: s.familyName,
          status,
          countedAbsentMinutes: counted,
          allowedAbsentMinutes: v?.allowedAbsentMinutes ?? null,
          share: own ? Math.round((counted / own) * 1000) / 1000 : null,
        };
      });
      return { classGroupId, annualMinutes: annual, summary, students: rows };
    });
  }

  /**
   * The dropout signals of a class, for whom the school shows them (`dropoutAudience`, STAT-1):
   * to anyone else who may read the class, `shown: false` and nothing computed.
   */
  risk(ctx: SchoolContext, classGroupId: string): Promise<ClassRisk> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      await requireClassTeacherAccess(tx, ctx, classGroupId, today);
      const audience = await dropoutAudienceOf(tx);
      const admin = isAdmin(ctx);
      const shown = mayReadDropoutRisk(
        {
          presidenza: hasAnyRole(ctx, PRESIDENZA_ROLES),
          admin,
          coordinator: await isClassCoordinator(tx, ctx, classGroupId, today),
          // requireClassTeacherAccess let a non-admin through: they teach in the class.
          classTeacher: !admin,
        },
        audience,
      );
      return {
        classGroupId,
        shown,
        students: shown ? await this.riskOf(tx, classGroupId) : [],
      };
    });
  }

  gradesOfClass(
    ctx: SchoolContext,
    classGroupId: string,
    from?: string,
    to?: string,
  ): Promise<GradeStats> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassTeacherAccess(tx, ctx, classGroupId, todayInItaly());
      const cls = await this.cls(tx, classGroupId);
      const [year] = await tx
        .select()
        .from(schoolYears)
        .where(eq(schoolYears.id, cls.schoolYearId));
      const range = {
        from: from ?? year?.startsOn ?? todayInItaly(),
        to: to ?? year?.endsOn ?? todayInItaly(),
      };
      const enrolled = await this.enrolled(tx, classGroupId, range.to);
      const rows = enrolled.length
        ? await tx
            .select({
              value: grades.value,
              subjectId: grades.subjectId,
              subjectName: subjects.name,
            })
            .from(grades)
            .innerJoin(subjects, eq(subjects.id, grades.subjectId))
            .where(
              and(
                inArray(
                  grades.studentId,
                  enrolled.map((s) => s.id),
                ),
                gte(grades.date, range.from),
                lte(grades.date, range.to),
                isNull(grades.cancelledAt),
              ),
            )
        : [];
      const bySubject = new Map<string, { name: string; values: number[] }>();
      for (const r of rows) {
        const entry = bySubject.get(r.subjectId) ?? { name: r.subjectName, values: [] };
        entry.values.push(Number(r.value));
        bySubject.set(r.subjectId, entry);
      }
      return {
        ...range,
        subjects: [...bySubject.entries()]
          .map(([subjectId, { name, values }]) => ({
            subjectId,
            subjectName: name,
            count: values.length,
            average: Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 100) / 100,
            distribution: gradeDistribution(values),
          }))
          .sort((a, b) => a.subjectName.localeCompare(b.subjectName)),
      };
    });
  }

  /** The school at a glance, by class: validity and dropout signals. */
  school(ctx: SchoolContext, schoolYearId: string): Promise<SchoolStats> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const classes = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.schoolYearId, schoolYearId))
        .orderBy(asc(classGroups.level), asc(classGroups.section));
      // The presidenza reads the school under every audience but `off` (STAT-1).
      const dropoutShown = mayReadDropoutRisk(
        { presidenza: true, admin: true, coordinator: false, classTeacher: false },
        await dropoutAudienceOf(tx),
      );
      const result: SchoolStats['classes'] = [];
      for (const cls of classes) {
        const enrolled = await this.enrolled(tx, cls.id, todayInItaly());
        const validity = await yearValidity(
          tx,
          cls.id,
          enrolled.map((s) => s.id),
        );
        const statuses = [...validity.values()].map((v) => v.status);
        result.push({
          classGroupId: cls.id,
          className: `${cls.level}ª ${cls.section}`,
          students: enrolled.length,
          validityAtRisk: statuses.filter((s) => s === 'at_risk').length,
          validityOverLimit: statuses.filter((s) => s === 'over_limit').length,
          dropoutHigh: dropoutShown
            ? (await this.riskOf(tx, cls.id)).filter((r) => r.level === 'high').length
            : 0,
        });
      }
      return { schoolYearId, dropoutShown, classes: result };
    });
  }

  /** Hours of the timetable on lesson days with no lesson signed by the teacher. */
  unsignedHours(ctx: SchoolContext, from: string, to: string): Promise<UnsignedHoursStats> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    if (to < from || (Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_UNSIGNED_RANGE_DAYS)
      throw badRequest(
        'invalid_range',
        `Intervallo in ordine e di al massimo ${MAX_UNSIGNED_RANGE_DAYS} giorni.`,
      );
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          entry: timetableEntries,
          post: teachings,
          cls: classGroups,
          name: users.displayName,
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .innerJoin(classGroups, eq(classGroups.id, timetableEntries.classGroupId))
        .innerJoin(users, eq(users.id, teachings.teacherId))
        .where(
          and(
            lte(timetableEntries.validFrom, to),
            or(isNull(timetableEntries.validTo), gte(timetableEntries.validTo, from)),
          ),
        );
      const signed = await tx
        .select({
          teacherId: lessonSignatures.teacherId,
          classGroupId: lessons.classGroupId,
          subjectId: lessons.subjectId,
          date: lessons.date,
          slot: lessons.slot,
        })
        .from(lessons)
        .innerJoin(lessonSignatures, eq(lessonSignatures.lessonId, lessons.id))
        .where(
          and(
            gte(lessons.date, from),
            lte(lessons.date, to),
            isNull(lessons.cancelledAt),
            isNull(lessonSignatures.cancelledAt),
          ),
        );
      // Hours signed on the day's sheet count where the school takes paper (HYB-11).
      signed.push(...(await paperSignedHours(tx, { from, to })).hours);
      const counts = new Map<string, { displayName: string; expected: number; signed: number }>();
      const lessonDay = new Map<string, boolean>();
      for (let d = from; d <= to; d = addDays(d, 1)) {
        for (const r of rows) {
          if (entriesOn([r.entry], d).length === 0) continue;
          const key = `${r.cls.id}|${d}`;
          if (!lessonDay.has(key))
            lessonDay.set(key, (await classDayStatus(tx, r.cls, d)).lessonDay);
          if (!lessonDay.get(key)) continue;
          const c = counts.get(r.post.teacherId) ?? { displayName: r.name, expected: 0, signed: 0 };
          c.expected++;
          if (
            signed.some(
              (s) =>
                s.teacherId === r.post.teacherId &&
                s.classGroupId === r.cls.id &&
                s.subjectId === r.post.subjectId &&
                s.date === d &&
                s.slot === r.entry.slot,
            )
          )
            c.signed++;
          counts.set(r.post.teacherId, c);
        }
      }
      return {
        from,
        to,
        teachers: [...counts.entries()]
          .map(([teacherId, c]) => ({ teacherId, ...c, unsigned: c.expected - c.signed }))
          .sort((a, b) => b.unsigned - a.unsigned || a.displayName.localeCompare(b.displayName)),
      };
    });
  }

  private async riskOf(
    tx: TenantTransaction,
    classGroupId: string,
  ): Promise<ClassRisk['students']> {
    const cls = await this.cls(tx, classGroupId);
    const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, cls.schoolYearId));
    const today = todayInItaly();
    const enrolled = await this.enrolled(tx, classGroupId, today);
    if (enrolled.length === 0) return [];
    const ids = enrolled.map((s) => s.id);
    const validity = await yearValidity(tx, classGroupId, ids);
    const gradeRows = await tx
      .select({
        studentId: grades.studentId,
        subjectId: grades.subjectId,
        date: grades.date,
        value: grades.value,
        weight: grades.weight,
      })
      .from(grades)
      .where(
        and(
          inArray(grades.studentId, ids),
          gte(grades.date, year?.startsOn ?? today),
          lte(grades.date, year?.endsOn ?? today),
          isNull(grades.cancelledAt),
        ),
      );
    // Notes that count as disciplinary by the school's category (or by kind, without one).
    const categories = await categoriesById(tx);
    const noteRows = (
      await tx
        .select({
          studentId: noteStudents.studentId,
          kind: notes.kind,
          categoryId: notes.categoryId,
        })
        .from(noteStudents)
        .innerJoin(notes, eq(notes.id, noteStudents.noteId))
        .where(
          and(
            inArray(noteStudents.studentId, ids),
            isNull(notes.cancelledAt),
            gte(notes.date, year?.startsOn ?? today),
          ),
        )
    ).filter((n) => noteCountsAsDisciplinary(n, categories));
    // The school's criteria (`/school/risk-settings`, `/school/grade-settings`).
    const thresholds = await riskThresholdsOf(tx);
    const { passMark } = await gradeSettingsOf(tx);
    const result: ClassRisk['students'] = [];
    for (const s of enrolled) {
      const own = gradeRows.filter((g) => g.studentId === s.id);
      const subjectsOf = [...new Set(own.map((g) => g.subjectId))];
      const insufficient = subjectsOf.filter((subjectId) => {
        const avg = weightedAverage(
          own
            .filter((g) => g.subjectId === subjectId)
            .map((g) => ({ value: Number(g.value), weight: Number(g.weight) })),
        );
        return avg !== null && avg < passMark;
      }).length;
      const counted = validity.get(s.id)?.countedAbsentMinutes ?? 0;
      // Measured on the student's own monte ore when there is one (TT-2).
      const annual = validity.get(s.id)?.annualMinutes ?? null;
      const risk = dropoutRisk(
        {
          absenceShare: annual ? counted / annual : null,
          trend: gradeTrend(own.map((g) => ({ date: g.date, value: Number(g.value) }))),
          disciplinaryNotes: noteRows.filter((n) => n.studentId === s.id).length,
          insufficientSubjects: insufficient,
        },
        thresholds,
      );
      if (risk.level !== 'none')
        result.push({
          studentId: s.id,
          givenName: s.givenName,
          familyName: s.familyName,
          level: risk.level,
          signals: risk.signals,
        });
    }
    return result;
  }

  /**
   * The averages of one subject in a class, by student, between two dates (default the year):
   * weighted like the register, with the class average and the count under the school's pass
   * mark. The figures the class page shows, computed here and not in the browser.
   */
  averages(
    ctx: SchoolContext,
    classGroupId: string,
    subjectId: string,
    from?: string,
    to?: string,
  ): Promise<ClassAverages> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassTeacherAccess(tx, ctx, classGroupId, todayInItaly());
      const cls = await this.cls(tx, classGroupId);
      const [year] = await tx
        .select()
        .from(schoolYears)
        .where(eq(schoolYears.id, cls.schoolYearId));
      const range = {
        from: from ?? year?.startsOn ?? todayInItaly(),
        to: to ?? year?.endsOn ?? todayInItaly(),
      };
      const { passMark } = await gradeSettingsOf(tx);
      // With judgements there is no mean (ORD-8): every average is null.
      const form = (await classRulesOf(tx, classGroupId))?.rules.dailyEvaluation ?? 'tenths';
      const enrolled = await this.enrolled(tx, classGroupId, range.to);
      const rows = enrolled.length
        ? await tx
            .select({ studentId: grades.studentId, value: grades.value, weight: grades.weight })
            .from(grades)
            .where(
              and(
                inArray(
                  grades.studentId,
                  enrolled.map((e) => e.id),
                ),
                eq(grades.subjectId, subjectId),
                gte(grades.date, range.from),
                lte(grades.date, range.to),
                isNull(grades.cancelledAt),
              ),
            )
        : [];
      const students = enrolled.map((e) => {
        const own = rows.filter((r) => r.studentId === e.id);
        return {
          studentId: e.id,
          givenName: e.givenName,
          familyName: e.familyName,
          average: averageOfMarks(
            form,
            own.map((r) => ({ value: Number(r.value), weight: Number(r.weight) })),
          ),
          grades: own.length,
        };
      });
      const known = students.map((st) => st.average).filter((a): a is number => a !== null);
      return {
        classGroupId,
        subjectId,
        ...range,
        passMark,
        students,
        classAverage: known.length
          ? Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 100) / 100
          : null,
        belowPassMark: known.filter((a) => a < passMark).length,
      };
    });
  }

  private async enrolled(tx: TenantTransaction, classGroupId: string, date: string) {
    return tx
      .select({ id: students.id, givenName: students.givenName, familyName: students.familyName })
      .from(enrollments)
      .innerJoin(students, eq(students.id, enrollments.studentId))
      .where(
        and(
          eq(enrollments.classGroupId, classGroupId),
          lte(enrollments.startsOn, date),
          or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
        ),
      )
      .orderBy(asc(students.familyName), asc(students.givenName));
  }

  private async cls(tx: TenantTransaction, id: string) {
    const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, id));
    if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
    return cls;
  }
}
