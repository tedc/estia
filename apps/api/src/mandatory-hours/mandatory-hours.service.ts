import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateExtracurricularActivity,
  CreatePctoActivity,
  MandatoryHours,
  PctoOverview,
  StudentPcto,
} from '@registro/contracts';
import {
  classGroups,
  courses,
  enrollments,
  extracurricularActivities,
  lessonSignatures,
  lessons,
  lessonTags,
  pctoActivities,
  schoolYears,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  hoursToMinutes,
  type LessonTag,
  mandatoryHoursProgress,
  newId,
  type PctoTrack,
  pctoRequiredMinutes,
  pctoTotalMinutes,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import {
  classOfStudent,
  hasCapability,
  isAdmin,
  relationToStudent,
  requireClassRegisterAccess,
  requireClassTeacherAccess,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { hoursRequirementsOf } from '../school-settings/criteria';

/**
 * Hours the law asks for across subjects (Educazione civica, orientation), counted from tagged
 * lessons, and the PCTO hours of each student.
 */
@Injectable()
export class MandatoryHoursService {
  constructor(private readonly actions: SchoolActions) {}

  /**
   * Progress of a class in its school year, with each teacher's contribution: for whoever acts on
   * its register, and for the Educazione civica referent of the school (aggregates only).
   */
  forClass(ctx: SchoolContext, classGroupId: string): Promise<MandatoryHours> {
    return this.actions.read(ctx, async (tx) => {
      if (!hasCapability(ctx, 'civics.overview'))
        await requireClassRegisterAccess(tx, ctx, classGroupId, todayInItaly());
      const [row] = await tx
        .select({ classGroup: classGroups, year: schoolYears })
        .from(classGroups)
        .innerJoin(schoolYears, eq(schoolYears.id, classGroups.schoolYearId))
        .where(eq(classGroups.id, classGroupId));
      if (!row) throw notFound('class_not_found', 'Classe inesistente.');
      const tagged = await tx
        .select({ lessonId: lessons.id, minutes: lessons.durationMinutes, tag: lessonTags.tag })
        .from(lessonTags)
        .innerJoin(lessons, eq(lessons.id, lessonTags.lessonId))
        .where(
          and(
            eq(lessons.classGroupId, classGroupId),
            gte(lessons.date, row.year.startsOn),
            lte(lessons.date, row.year.endsOn),
            isNull(lessons.cancelledAt),
          ),
        );
      const lessonIds = [...new Set(tagged.map((t) => t.lessonId))];
      const signatures = lessonIds.length
        ? await tx
            .select({
              lessonId: lessonSignatures.lessonId,
              teacherId: lessonSignatures.teacherId,
              name: users.displayName,
            })
            .from(lessonSignatures)
            .innerJoin(users, eq(users.id, lessonSignatures.teacherId))
            .where(
              and(
                inArray(lessonSignatures.lessonId, lessonIds),
                isNull(lessonSignatures.cancelledAt),
              ),
            )
        : [];
      const names = new Map(signatures.map((s) => [s.teacherId, s.name]));
      const progress = mandatoryHoursProgress(
        lessonIds.map((id) => ({
          tags: tagged.filter((t) => t.lessonId === id).map((t) => t.tag as LessonTag),
          durationMinutes: tagged.find((t) => t.lessonId === id)?.minutes ?? 0,
          signers: signatures.filter((s) => s.lessonId === id).map((s) => s.teacherId),
        })),
        row.classGroup.level,
        // The school's yearly hours (`/school/hours-settings`), the law's by default.
        await hoursRequirementsOf(tx),
        // Activities of the class outside the timetable (orientation in years I and II).
        (
          await tx
            .select({
              tag: extracurricularActivities.tag,
              minutes: extracurricularActivities.minutes,
            })
            .from(extracurricularActivities)
            .where(
              and(
                eq(extracurricularActivities.classGroupId, classGroupId),
                isNull(extracurricularActivities.cancelledAt),
              ),
            )
        ).map((a) => ({ tag: a.tag as LessonTag, minutes: a.minutes })),
      );
      return {
        classGroupId,
        schoolYearId: row.year.id,
        level: row.classGroup.level,
        requirements: progress.map((p) => ({
          ...p,
          byTeacher: p.byTeacher.map((t) => ({
            ...t,
            teacherName: names.get(t.teacherId) ?? t.teacherId,
          })),
        })),
      };
    });
  }

  /** Recorded by the administration or a teacher of the student's class (the school tutor). */
  createPcto(ctx: SchoolContext, input: CreatePctoActivity): Promise<CreatedResponse> {
    const id = newId('pctoActivity');
    return this.actions.write(ctx, async (tx) => {
      const classGroupId = await classOfStudent(tx, input.studentId, input.startsOn);
      if (!classGroupId)
        throw badRequest('student_not_enrolled', 'Lo studente non era iscritto in quella data.');
      await requireClassRegisterAccess(tx, ctx, classGroupId, input.startsOn);
      const minutes = hoursToMinutes(input.hours);
      if (minutes === null) throw badRequest('invalid_hours', 'Indica ore maggiori di zero.');
      await tx.insert(pctoActivities).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        schoolYearId: input.schoolYearId,
        activity: input.activity,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        minutes,
        tutorName: input.tutorName,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'pcto.create',
          targetId: id,
          details: { studentId: input.studentId, minutes },
        },
      };
    });
  }

  cancelPcto(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(pctoActivities).where(eq(pctoActivities.id, id));
      if (!row) throw notFound('pcto_not_found', 'Attività PCTO inesistente.');
      if (!isAdmin(ctx) && row.recordedBy !== ctx.userId)
        throw forbidden(
          'not_your_record',
          'Può annullare solo chi l’ha registrata o la presidenza.',
        );
      await tx
        .update(pctoActivities)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(pctoActivities.id, id));
      return { result: { id }, record: { action: 'pcto.cancel', targetId: id, details: input } };
    });
  }

  /** All the student's PCTO activities across years, and the total of those standing. */
  /**
   * An activity of the whole class outside the timetable (an orientation module in year I or
   * II): a teacher of the class or the administration records it, it counts where the level allows.
   */
  addExtracurricular(
    ctx: SchoolContext,
    classGroupId: string,
    input: CreateExtracurricularActivity,
  ): Promise<CreatedResponse> {
    const id = newId('extracurricularActivity');
    return this.actions.write(ctx, async (tx) => {
      await requireClassTeacherAccess(tx, ctx, classGroupId, todayInItaly());
      await tx.insert(extracurricularActivities).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId,
        tag: input.tag,
        date: input.date,
        minutes: input.minutes,
        description: input.description,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'extracurricular.create',
          targetId: id,
          details: { classGroupId, tag: input.tag, minutes: input.minutes },
        },
      };
    });
  }

  cancelExtracurricular(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(extracurricularActivities)
        .where(eq(extracurricularActivities.id, id));
      if (!row) throw notFound('extracurricular_not_found', 'Attività inesistente.');
      if (row.recordedBy !== ctx.userId && !isAdmin(ctx))
        throw forbidden('not_your_record', 'Annulla chi l’ha registrata o la segreteria.');
      await tx
        .update(extracurricularActivities)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(extracurricularActivities.id, id));
      return {
        result: { id },
        record: { action: 'extracurricular.cancel', targetId: id, details: input },
      };
    });
  }

  forStudent(ctx: SchoolContext, studentId: string): Promise<StudentPcto> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select()
        .from(pctoActivities)
        .where(eq(pctoActivities.studentId, studentId))
        .orderBy(asc(pctoActivities.startsOn));
      return {
        studentId,
        activities: rows.map((r) => ({
          id: r.id,
          studentId: r.studentId,
          schoolYearId: r.schoolYearId,
          activity: r.activity,
          startsOn: r.startsOn,
          endsOn: r.endsOn,
          minutes: r.minutes,
          tutorName: r.tutorName,
          recordedBy: r.recordedBy,
          cancellation: cancellationOf(r),
        })),
        totalMinutes: pctoTotalMinutes(rows.filter((r) => r.cancelledAt === null)),
        requiredMinutes: pctoRequiredMinutes(await pctoTrackOf(tx, studentId)),
      };
    });
  }

  /** Every class of the year with each student's standing PCTO hours: the PCTO referent's view. */
  overview(ctx: SchoolContext, schoolYearId: string | undefined): Promise<PctoOverview> {
    if (!hasCapability(ctx, 'pcto.overview'))
      throw forbidden(
        'pcto_referent_required',
        'Le ore PCTO di tutte le classi le vede il referente.',
      );
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const [year] = schoolYearId
        ? await tx.select().from(schoolYears).where(eq(schoolYears.id, schoolYearId))
        : await tx
            .select()
            .from(schoolYears)
            .where(and(lte(schoolYears.startsOn, today), gte(schoolYears.endsOn, today)));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const classes = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.schoolYearId, year.id))
        .orderBy(asc(classGroups.level), asc(classGroups.section));
      const ids = classes.map((c) => c.id);
      const enrolled = ids.length
        ? await tx
            .select({
              studentId: enrollments.studentId,
              classGroupId: enrollments.classGroupId,
              givenName: students.givenName,
              familyName: students.familyName,
            })
            .from(enrollments)
            .innerJoin(students, eq(students.id, enrollments.studentId))
            .where(and(inArray(enrollments.classGroupId, ids), isNull(enrollments.endsOn)))
            .orderBy(asc(students.familyName), asc(students.givenName))
        : [];
      const activities = enrolled.length
        ? await tx
            .select()
            .from(pctoActivities)
            .where(
              and(
                inArray(
                  pctoActivities.studentId,
                  enrolled.map((e) => e.studentId),
                ),
                isNull(pctoActivities.cancelledAt),
              ),
            )
        : [];
      return {
        schoolYearId: year.id,
        classes: classes.map((c) => ({
          classGroupId: c.id,
          className: `${c.level}ª ${c.section}`,
          students: enrolled
            .filter((e) => e.classGroupId === c.id)
            .map((e) => ({
              studentId: e.studentId,
              studentName: `${e.familyName} ${e.givenName}`,
              totalMinutes: pctoTotalMinutes(activities.filter((a) => a.studentId === e.studentId)),
            })),
        })),
      };
    });
  }
}

/** The PCTO track of the course of the student's class today (a vocational one if not set). */
async function pctoTrackOf(tx: TenantTransaction, studentId: string): Promise<PctoTrack | null> {
  const classGroupId = await classOfStudent(tx, studentId, todayInItaly());
  if (!classGroupId) return null;
  const [row] = await tx
    .select({ track: courses.pctoTrack, vocational: courses.vocational })
    .from(classGroups)
    .innerJoin(courses, eq(courses.id, classGroups.courseId))
    .where(eq(classGroups.id, classGroupId));
  if (!row) return null;
  return (row.track as PctoTrack | null) ?? (row.vocational ? 'professionale' : null);
}
