import { Injectable } from '@nestjs/common';
import type {
  AddStudyGroupMembers,
  Campus,
  ClassGroup,
  Course,
  CreateCampus,
  CreateClass,
  CreateCourse,
  CreatedResponse,
  CreateNamed,
  CreatePeriod,
  CreateSchoolYear,
  CreateStudyGroup,
  CreateSubject,
  CreateTeaching,
  RemoveStudyGroupMembers,
  SetCampusSchoolLevel,
  SetClassCourse,
  SetClassSchoolLevel,
  StudyGroupMember,
  Teaching,
} from '@registro/contracts';
import {
  campuses,
  classGroups,
  courses,
  enrollments,
  memberships,
  periods,
  religionChoices,
  schoolYears,
  students,
  studyGroupMembers,
  studyGroups,
  subjects,
  teachings,
} from '@registro/db';
import {
  classLabel,
  initialSchoolLevel,
  isValidClassYear,
  newId,
  SCHOOL_LEVEL_YEARS,
  type SchoolLevel,
} from '@registro/domain';
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classesKeptOn,
  isAdmin,
  requireAnyRole,
  STAFF_ROLES,
  teachingsOn,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';

/** School structure: who may change it is the administration; staff may read it. */
@Injectable()
export class StructureService {
  constructor(private readonly actions: SchoolActions) {}

  listSchoolYears(ctx: SchoolContext) {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) =>
      tx
        .select({
          id: schoolYears.id,
          label: schoolYears.label,
          startsOn: schoolYears.startsOn,
          endsOn: schoolYears.endsOn,
        })
        .from(schoolYears)
        .orderBy(asc(schoolYears.startsOn)),
    );
  }

  createSchoolYear(ctx: SchoolContext, input: CreateSchoolYear): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('schoolYear');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(schoolYears).values({ id, schoolId: ctx.schoolId, ...input });
      return { result: { id }, record: { action: 'school_year.create', targetId: id } };
    });
  }

  listPeriods(ctx: SchoolContext, schoolYearId: string) {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions
      .read(ctx, (tx) =>
        tx
          .select()
          .from(periods)
          .where(eq(periods.schoolYearId, schoolYearId))
          .orderBy(asc(periods.ordinal)),
      )
      .then((rows) => rows.map(({ schoolId: _s, createdAt: _c, ...p }) => p));
  }

  createPeriod(
    ctx: SchoolContext,
    schoolYearId: string,
    input: CreatePeriod,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('period');
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      if (input.startsOn < year.startsOn || input.endsOn > year.endsOn) {
        throw badRequest('period_outside_year', 'Il periodo deve stare dentro l’anno scolastico.');
      }
      await tx.insert(periods).values({ id, schoolId: ctx.schoolId, schoolYearId, ...input });
      return { result: { id }, record: { action: 'period.create', targetId: id } };
    });
  }

  listNamed(ctx: SchoolContext, kind: 'courses' | 'campuses' | 'subjects') {
    requireAnyRole(ctx, STAFF_ROLES);
    const table = { courses, campuses, subjects }[kind];
    return this.actions.read(ctx, (tx) =>
      tx
        .select({ id: table.id, name: table.name, ministryCode: table.ministryCode })
        .from(table)
        .orderBy(asc(table.name)),
    );
  }

  /** Courses (indirizzi), with whether they are vocational (their students have a PFI). */
  listCourses(ctx: SchoolContext): Promise<Course[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) =>
      tx
        .select({
          id: courses.id,
          name: courses.name,
          ministryCode: courses.ministryCode,
          vocational: courses.vocational,
        })
        .from(courses)
        .orderBy(asc(courses.name)),
    );
  }

  createCourse(ctx: SchoolContext, input: CreateCourse) {
    return this.createNamed(ctx, 'course', input, (tx, id) =>
      tx.insert(courses).values({ id, schoolId: ctx.schoolId, ...input }),
    );
  }

  /** Plessi with their school level, the starting value of their new classes (ORD-2). */
  listCampuses(ctx: SchoolContext): Promise<Campus[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) =>
      tx
        .select({
          id: campuses.id,
          name: campuses.name,
          ministryCode: campuses.ministryCode,
          schoolLevel: campuses.schoolLevel,
        })
        .from(campuses)
        .orderBy(asc(campuses.name)),
    );
  }

  /** The school level of a plesso: only the starting value of new classes, never theirs. */
  setCampusSchoolLevel(
    ctx: SchoolContext,
    id: string,
    input: SetCampusSchoolLevel,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(campuses).where(eq(campuses.id, id));
      if (!row) throw notFound('campus_not_found', 'Plesso inesistente.');
      await tx.update(campuses).set({ schoolLevel: input.schoolLevel }).where(eq(campuses.id, id));
      return {
        result: { id },
        record: {
          action: 'campus.set_school_level',
          targetId: id,
          details: { from: row.schoolLevel, to: input.schoolLevel },
        },
      };
    });
  }

  createCampus(ctx: SchoolContext, input: CreateCampus) {
    return this.createNamed(ctx, 'campus', input, (tx, id) =>
      tx.insert(campuses).values({ id, schoolId: ctx.schoolId, ...input }),
    );
  }

  createSubject(ctx: SchoolContext, input: CreateSubject) {
    return this.createNamed(ctx, 'subject', input, (tx, id) =>
      tx.insert(subjects).values({ id, schoolId: ctx.schoolId, ...input }),
    );
  }

  async listClasses(ctx: SchoolContext, schoolYearId?: string): Promise<ClassGroup[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    const rows = await this.actions.read(ctx, (tx) =>
      tx
        .select()
        .from(classGroups)
        .where(schoolYearId ? eq(classGroups.schoolYearId, schoolYearId) : undefined)
        .orderBy(asc(classGroups.schoolLevel), asc(classGroups.level), asc(classGroups.section)),
    );
    return rows.map(toClass);
  }

  /**
   * A class of a school level: the request's, otherwise the plesso's, otherwise the only one the
   * school uses (ORD-2). The year of course must fit the school level (none for the infanzia).
   */
  createClass(ctx: SchoolContext, input: CreateClass): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('classGroup');
    return this.actions.write(ctx, async (tx) => {
      const { schoolLevel: asked, level, ...rest } = input;
      let campusLevel: SchoolLevel | null = null;
      if (input.campusId) {
        const [campus] = await tx
          .select({ schoolLevel: campuses.schoolLevel })
          .from(campuses)
          .where(eq(campuses.id, input.campusId));
        if (!campus) throw notFound('campus_not_found', 'Plesso inesistente.');
        campusLevel = campus.schoolLevel;
      }
      const schoolLevel =
        asked ??
        initialSchoolLevel({
          campusLevel,
          schoolLevels: campusLevel ? [] : await schoolLevelsOf(tx),
        });
      if (!schoolLevel)
        throw badRequest(
          'school_level_required',
          'La scuola ha più ordini: scegli l’ordine della classe o un plesso che lo dica.',
        );
      const year = level ?? null;
      requireClassYear(schoolLevel, year);
      await tx
        .insert(classGroups)
        .values({ id, schoolId: ctx.schoolId, ...rest, schoolLevel, level: year });
      return {
        result: { id },
        record: { action: 'class.create', targetId: id, details: { schoolLevel } },
      };
    });
  }

  /**
   * The school level and year of course of a class already created, e.g. a class of a
   * comprensivo made before ORD-2 with the default level. The audit log keeps the values before.
   */
  setClassSchoolLevel(
    ctx: SchoolContext,
    id: string,
    input: SetClassSchoolLevel,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(classGroups).where(eq(classGroups.id, id));
      if (!row) throw notFound('class_not_found', 'Classe inesistente.');
      requireClassYear(input.schoolLevel, input.level);
      await tx
        .update(classGroups)
        .set({ schoolLevel: input.schoolLevel, level: input.level })
        .where(eq(classGroups.id, id));
      return {
        result: { id },
        record: {
          action: 'class.set_school_level',
          targetId: id,
          details: { from: { schoolLevel: row.schoolLevel, level: row.level }, to: input },
        },
      };
    });
  }

  /**
   * The course and campus of a class: a class created without a course becomes vocational (its
   * students get a PFI), or moves to another plesso. The audit log keeps the values before.
   */
  setClassCourse(ctx: SchoolContext, id: string, input: SetClassCourse): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(classGroups).where(eq(classGroups.id, id));
      if (!row) throw notFound('class_not_found', 'Classe inesistente.');
      if (input.courseId) {
        const [course] = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.id, input.courseId));
        if (!course) throw notFound('course_not_found', 'Indirizzo inesistente.');
      }
      if (input.campusId) {
        const [campus] = await tx
          .select({ id: campuses.id })
          .from(campuses)
          .where(eq(campuses.id, input.campusId));
        if (!campus) throw notFound('campus_not_found', 'Plesso inesistente.');
      }
      await tx
        .update(classGroups)
        .set({ courseId: input.courseId, campusId: input.campusId })
        .where(eq(classGroups.id, id));
      return {
        result: { id },
        record: {
          action: 'class.set_course',
          targetId: id,
          details: {
            from: { courseId: row.courseId, campusId: row.campusId },
            to: input,
          },
        },
      };
    });
  }

  listStudyGroups(ctx: SchoolContext, schoolYearId?: string) {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) =>
      tx
        .select({
          id: studyGroups.id,
          schoolYearId: studyGroups.schoolYearId,
          kind: studyGroups.kind,
          name: studyGroups.name,
        })
        .from(studyGroups)
        .where(schoolYearId ? eq(studyGroups.schoolYearId, schoolYearId) : undefined)
        .orderBy(asc(studyGroups.name)),
    );
  }

  createStudyGroup(ctx: SchoolContext, input: CreateStudyGroup): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('studyGroup');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(studyGroups).values({ id, schoolId: ctx.schoolId, ...input });
      return { result: { id }, record: { action: 'study_group.create', targetId: id } };
    });
  }

  addStudyGroupMembers(ctx: SchoolContext, studyGroupId: string, input: AddStudyGroupMembers) {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [group] = await tx.select().from(studyGroups).where(eq(studyGroups.id, studyGroupId));
      if (!group) throw notFound('study_group_not_found', 'Gruppo inesistente.');
      // Members must be enrolled in a class of the group's school year.
      const valid = await tx
        .select({ id: enrollments.id, studentId: enrollments.studentId })
        .from(enrollments)
        .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
        .where(
          and(
            inArray(enrollments.id, input.enrollmentIds),
            eq(classGroups.schoolYearId, group.schoolYearId),
          ),
        );
      if (valid.length !== new Set(input.enrollmentIds).size) {
        throw badRequest(
          'enrollment_not_in_year',
          'Ogni iscrizione deve appartenere all’anno del gruppo.',
        );
      }
      // The alternative activity gathers only who chose it for that year (REG-5).
      if (group.kind === 'religion_alternative') {
        const choosing = await tx
          .select({ studentId: religionChoices.studentId })
          .from(religionChoices)
          .where(
            and(
              eq(religionChoices.schoolYearId, group.schoolYearId),
              eq(religionChoices.choice, 'alternative_activity'),
              inArray(
                religionChoices.studentId,
                valid.map((v) => v.studentId),
              ),
              isNull(religionChoices.cancelledAt),
            ),
          );
        const chose = new Set(choosing.map((c) => c.studentId));
        if (valid.some((v) => !chose.has(v.studentId)))
          throw badRequest(
            'not_alternative_activity',
            'Nel gruppo dell’attività alternativa va solo chi l’ha scelta per l’anno.',
          );
      }
      await tx
        .insert(studyGroupMembers)
        .values(
          input.enrollmentIds.map((enrollmentId) => ({
            schoolId: ctx.schoolId,
            studyGroupId,
            enrollmentId,
          })),
        )
        .onConflictDoNothing();
      return {
        result: { added: input.enrollmentIds.length },
        record: {
          action: 'study_group.add_members',
          targetId: studyGroupId,
          details: { enrollmentIds: input.enrollmentIds },
        },
      };
    });
  }

  listStudyGroupMembers(ctx: SchoolContext, studyGroupId: string): Promise<StudyGroupMember[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [group] = await tx
        .select({ id: studyGroups.id })
        .from(studyGroups)
        .where(eq(studyGroups.id, studyGroupId));
      if (!group) throw notFound('study_group_not_found', 'Gruppo inesistente.');
      // SEC-9: the office and the teachers of the group read every member; another teacher
      // only the members of the classes whose register they keep today.
      const today = todayInItaly();
      const teachesGroup =
        !isAdmin(ctx) &&
        (await teachingsOn(tx, ctx.userId, today)).some((p) => p.studyGroupId === studyGroupId);
      const classes = isAdmin(ctx) || teachesGroup ? null : await classesKeptOn(tx, ctx, today);
      const rows = await tx
        .select({
          enrollmentId: enrollments.id,
          studentId: students.id,
          givenName: students.givenName,
          familyName: students.familyName,
          classGroupId: classGroups.id,
          level: classGroups.level,
          section: classGroups.section,
          enrollmentEndsOn: enrollments.endsOn,
        })
        .from(studyGroupMembers)
        .innerJoin(enrollments, eq(enrollments.id, studyGroupMembers.enrollmentId))
        .innerJoin(students, eq(students.id, enrollments.studentId))
        .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
        .where(eq(studyGroupMembers.studyGroupId, studyGroupId))
        .orderBy(asc(students.familyName), asc(students.givenName));
      return rows
        .filter((m) => classes === null || classes.has(m.classGroupId))
        .map(({ level, section, ...m }) => ({
          ...m,
          className: classLabel({ level, section }),
        }));
    });
  }

  /**
   * Takes students out of a group. Membership is a setting, not an act: the row goes, the
   * audit log keeps who was in the group and who took them out.
   */
  removeStudyGroupMembers(
    ctx: SchoolContext,
    studyGroupId: string,
    input: RemoveStudyGroupMembers,
  ) {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [group] = await tx.select().from(studyGroups).where(eq(studyGroups.id, studyGroupId));
      if (!group) throw notFound('study_group_not_found', 'Gruppo inesistente.');
      const removed = await tx
        .delete(studyGroupMembers)
        .where(
          and(
            eq(studyGroupMembers.studyGroupId, studyGroupId),
            inArray(studyGroupMembers.enrollmentId, input.enrollmentIds),
          ),
        )
        .returning({ enrollmentId: studyGroupMembers.enrollmentId });
      if (removed.length === 0)
        throw notFound('not_a_member', 'Nessuno di questi studenti fa parte del gruppo.');
      return {
        result: { removed: removed.length },
        record: {
          action: 'study_group.remove_members',
          targetId: studyGroupId,
          details: { enrollmentIds: removed.map((r) => r.enrollmentId) },
        },
      };
    });
  }

  async listTeachings(
    ctx: SchoolContext,
    filter: { classGroupId?: string; teacherId?: string },
  ): Promise<Teaching[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) =>
      tx
        .select({
          id: teachings.id,
          teacherId: teachings.teacherId,
          classGroupId: teachings.classGroupId,
          studyGroupId: teachings.studyGroupId,
          subjectId: teachings.subjectId,
          kind: teachings.kind,
          startsOn: teachings.startsOn,
          endsOn: teachings.endsOn,
        })
        .from(teachings)
        .where(
          and(
            filter.classGroupId ? eq(teachings.classGroupId, filter.classGroupId) : undefined,
            filter.teacherId ? eq(teachings.teacherId, filter.teacherId) : undefined,
          ),
        ),
    );
  }

  createTeaching(ctx: SchoolContext, input: CreateTeaching): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('teaching');
    return this.actions.write(ctx, async (tx) => {
      const teacherRoles = await tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, input.teacherId),
            inArray(memberships.role, ['teacher', 'class_coordinator']),
          ),
        );
      if (teacherRoles.length === 0) {
        throw badRequest(
          'not_a_teacher',
          'La persona non ha il ruolo di docente in questa scuola.',
        );
      }
      await tx.insert(teachings).values({ id, schoolId: ctx.schoolId, ...input });
      return { result: { id }, record: { action: 'teaching.create', targetId: id } };
    });
  }

  private createNamed(
    ctx: SchoolContext,
    entity: 'course' | 'campus' | 'subject',
    input: CreateNamed,
    insert: (
      tx: Parameters<Parameters<SchoolActions['write']>[1]>[0],
      id: string,
    ) => Promise<unknown>,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId(entity);
    return this.actions.write(ctx, async (tx) => {
      await insert(tx, id);
      return {
        result: { id },
        record: { action: `${entity}.create`, targetId: id, details: { name: input.name } },
      };
    });
  }
}

/** The school levels a school already uses, in its classes and its plessi. */
async function schoolLevelsOf(tx: Parameters<Parameters<SchoolActions['write']>[1]>[0]) {
  const [ofClasses, ofCampuses] = await Promise.all([
    tx.selectDistinct({ schoolLevel: classGroups.schoolLevel }).from(classGroups),
    tx
      .selectDistinct({ schoolLevel: campuses.schoolLevel })
      .from(campuses)
      .where(isNotNull(campuses.schoolLevel)),
  ]);
  return [...ofClasses, ...ofCampuses].flatMap((r) => (r.schoolLevel ? [r.schoolLevel] : []));
}

/** Refuses a year of course outside the range of the school level (none for the infanzia). */
function requireClassYear(schoolLevel: SchoolLevel, level: number | null) {
  if (isValidClassYear(schoolLevel, level)) return;
  const years = SCHOOL_LEVEL_YEARS[schoolLevel];
  throw unprocessable(
    'class_year_invalid',
    years
      ? `L’anno di corso per questo ordine va da ${years.min} a ${years.max}.`
      : 'Una sezione dell’infanzia non ha anno di corso.',
  );
}

export function toClass(row: typeof classGroups.$inferSelect): ClassGroup {
  return {
    id: row.id,
    schoolYearId: row.schoolYearId,
    schoolLevel: row.schoolLevel,
    level: row.level,
    section: row.section,
    name: classLabel(row),
    courseId: row.courseId,
    campusId: row.campusId,
    annualMinutes: row.annualMinutes,
  };
}
