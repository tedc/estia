import { Injectable } from '@nestjs/common';
import type {
  AcceptJustification,
  AttendanceCreated,
  AttendanceEvent,
  CancelRequest,
  CorrectTopic,
  CreateAttendanceEvent,
  CreatedResponse,
  CreateGrade,
  CreateJustification,
  CreateLesson,
  CreateNote,
  Grade,
  JustificationSummary,
  Lesson,
  Note,
} from '@registro/contracts';
import {
  attendanceEvents,
  enrollments,
  grades,
  guardianships,
  homeworkAssignments,
  justifications,
  lessonSignatures,
  lessons,
  lessonTags,
  lessonTopicRevisions,
  memberships,
  noteStudents,
  notes,
  outOfClassActivities,
  pickupDelegations,
  schools,
  standingPermissions,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  type AttendanceAuthorisation,
  anticipationSigning,
  checkHomeworkDue,
  checkSportMotive,
  checkTopicCorrection,
  DEFAULT_GRADE_SCALE,
  formatClock,
  isAdult,
  missedMinutes,
  newId,
  noteKindOf,
  parseClock,
  parseGrade,
  permissionAppliesOn,
  type SignatureRole,
  signatureRoleFor,
  slotAtClock,
  spokenGrade,
  substituteMayRecord,
  topicCorrectableUntil,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { requireOpenDay } from '../calendar/school-calendar';
import { individualExitWarning } from '../class-events/exit-clearance';
import {
  classOfStudent,
  hasAnyRole,
  inSpans,
  isAdmin,
  isClassCoordinator,
  mayAnnulOthersActs,
  mayOverrideRegister,
  PRESIDENZA_ROLES,
  postsInClass,
  registerDaysIn,
  relationToStudent,
  requireClassRegisterAccess,
  requireClassRegisterWrite,
  STAFF_ROLES,
  standingSubstitution,
  teachesClass,
  teachingsOn,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardianMayAct } from '../common/guardians';
import { familyOf, notify } from '../common/notify';
import { linkDeliberation, requireAuthorisingDeliberation } from '../deliberations/authorising';
import { applyEarlyExitRequest } from '../family-requests/family-acts';
import { classRulesOf } from '../level-rules/level-rules';
import { activeCategoryOf, categoriesById, toNote } from '../notes/note-categories.service';
import type { SchoolContext } from '../school-context/school-context';
import {
  coverOptionsOf,
  studentAthleteOptionsOf,
  topicCorrectionDaysOf,
} from '../school-settings/criteria';
import { isStudentAthleteOn } from '../student-athletes/student-athletes.service';
import { classHoursOn } from '../timetable/day-hours';
import { tripHoursOfStudents } from '../trips/trip-days';
import { cancellationBy, cancellationOf, type Tx } from './cancellation';
import { justificationSource, standingJustifications } from './justifications';

const GRADE_PARSE_MESSAGES = {
  empty: 'Scrivi un voto.',
  unrecognized: 'Voto non riconosciuto: usa per esempio 7, 6+, 6½, 5/6, 7-.',
  out_of_range: 'Voto fuori dalla scala della scuola.',
} as const;

/** The daily register. Acts are inserted and cancelled, never edited (docs/data-model.md). */
@Injectable()
export class RegisterService {
  constructor(private readonly actions: SchoolActions) {}

  // ── Lessons ────────────────────────────────────────────────────────────────

  async listLessons(
    ctx: SchoolContext,
    classGroupId: string,
    from: string,
    to: string,
  ): Promise<Lesson[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, to);
      const rows = await tx
        .select()
        .from(lessons)
        .where(
          and(
            eq(lessons.classGroupId, classGroupId),
            gte(lessons.date, from),
            lte(lessons.date, to),
          ),
        )
        .orderBy(asc(lessons.date), asc(lessons.slot));
      const lessonIds = rows.map((r) => r.id);
      const signatures = rows.length
        ? await tx
            .select({
              lessonId: lessonSignatures.lessonId,
              teacherId: lessonSignatures.teacherId,
              role: lessonSignatures.role,
              substitutionId: lessonSignatures.substitutionId,
            })
            .from(lessonSignatures)
            .where(
              and(
                inArray(lessonSignatures.lessonId, lessonIds),
                isNull(lessonSignatures.cancelledAt),
              ),
            )
            .orderBy(asc(lessonSignatures.signedAt))
        : [];
      const tags = rows.length
        ? await tx.select().from(lessonTags).where(inArray(lessonTags.lessonId, lessonIds))
        : [];
      const assignments = rows.length
        ? await tx
            .select()
            .from(homeworkAssignments)
            .where(inArray(homeworkAssignments.lessonId, lessonIds))
            .orderBy(asc(homeworkAssignments.dueOn))
        : [];
      const revisions = rows.length
        ? await tx
            .select()
            .from(lessonTopicRevisions)
            .where(inArray(lessonTopicRevisions.lessonId, lessonIds))
            .orderBy(asc(lessonTopicRevisions.revisedAt))
        : [];
      const windowDays = await topicCorrectionDaysOf(tx);
      return rows.map((row) => {
        const own = signatures.filter((s) => s.lessonId === row.id);
        return {
          id: row.id,
          classGroupId: row.classGroupId,
          studyGroupId: row.studyGroupId,
          subjectId: row.subjectId,
          date: row.date,
          slot: row.slot,
          durationMinutes: row.durationMinutes,
          topic: row.topic,
          topicHistory: revisions
            .filter((r) => r.lessonId === row.id)
            .map((r) => ({
              topic: r.previousTopic,
              changedBy: r.revisedBy,
              changedAt: r.revisedAt.toISOString(),
            })),
          topicCorrectableUntil: topicCorrectableUntil(row.date, windowDays),
          homework: row.homework,
          signedBy: own.map((s) => s.teacherId),
          tags: tags.filter((t) => t.lessonId === row.id).map((t) => t.tag),
          signatures: own.map(({ lessonId: _l, ...s }) => s),
          assignments: assignments
            .filter((a) => a.lessonId === row.id)
            .map((a) => ({
              id: a.id,
              dueOn: a.dueOn,
              text: a.text,
              cancellation: cancellationOf(a),
            })),
          cancellation: cancellationOf(row),
        };
      });
    });
  }

  /**
   * Records a lesson; a teacher who records it also signs it, in the role of their teaching post.
   * A substitute authorised for that hour records it for the absent teacher's subject. Who
   * anticipates signs as the school chose (SUB-8): their own subject, or as the substitute.
   */
  createLesson(ctx: SchoolContext, input: CreateLesson): Promise<CreatedResponse> {
    const id = newId('lesson');
    return this.actions.write(ctx, async (tx) => {
      await requireOpenDay(tx, input.classGroupId, input.date);
      const signer = await this.signerFor(tx, ctx, input.classGroupId, input.date, input.slot);
      if (signer?.anticipation) {
        const check = anticipationSigning(
          signer.anticipationSignature,
          {
            absentSubjectId: signer.anticipation.subjectId,
            classSubjectIds: signer.posts
              .filter((p) => p.kind !== 'support')
              .map((p) => p.subjectId),
            ownSubjectIds: (await teachingsOn(tx, ctx.userId, input.date)).map((p) => p.subjectId),
          },
          input.subjectId,
        );
        if (!check.ok)
          throw badRequest(
            check.reason,
            check.reason === 'anticipation_own_subject'
              ? 'Nell’ora anticipata si firma la propria materia.'
              : 'In supplenza si firma l’ora della materia del docente assente o di una tua materia.',
          );
      } else if (signer?.substitution) {
        const own = (await teachingsOn(tx, ctx.userId, input.date)).map((p) => p.subjectId);
        if (!substituteMayRecord(signer.substitution.subjectId, own, input.subjectId))
          throw badRequest(
            'substitution_subject_mismatch',
            'In supplenza si firma l’ora della materia del docente assente o di una tua materia.',
          );
      } else {
        await requireClassRegisterWrite(tx, ctx, input.classGroupId, input.date, input.subjectId);
      }
      for (const assignment of input.assignments) {
        if (!checkHomeworkDue(input.date, assignment.dueOn).ok)
          throw badRequest(
            'due_before_assigned',
            'La consegna dei compiti non può precedere il giorno della lezione.',
          );
      }
      const { assignments, tags, ...lesson } = input;
      await tx.insert(lessons).values({ id, schoolId: ctx.schoolId, ...lesson });
      const role = signer ? this.roleOf(signer, input.subjectId) : null;
      if (signer && role)
        await tx.insert(lessonSignatures).values({
          schoolId: ctx.schoolId,
          lessonId: id,
          teacherId: ctx.userId,
          role,
          substitutionId: signer.substitution?.id ?? null,
        });
      if (tags.length > 0)
        await tx
          .insert(lessonTags)
          .values([...new Set(tags)].map((tag) => ({ schoolId: ctx.schoolId, lessonId: id, tag })));
      if (assignments.length > 0)
        await tx.insert(homeworkAssignments).values(
          assignments.map((a) => ({
            id: newId('homeworkAssignment'),
            schoolId: ctx.schoolId,
            lessonId: id,
            dueOn: a.dueOn,
            text: a.text,
            assignedBy: ctx.userId,
          })),
        );
      return {
        result: { id },
        record: {
          action: 'lesson.create',
          targetId: id,
          details: {
            signed: Boolean(signer),
            role,
            assignments: assignments.length,
            tags,
          },
        },
      };
    });
  }

  /** Co-teaching (ITP, support) or a substitute: another teacher adds their signature. */
  signLesson(ctx: SchoolContext, lessonId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const lesson = await this.activeLesson(tx, lessonId);
      const signer = await this.signerFor(tx, ctx, lesson.classGroupId, lesson.date, lesson.slot);
      if (!signer) {
        throw forbidden('not_your_class', 'Solo un docente della classe può firmare.');
      }
      const role = this.roleOf(signer, lesson.subjectId);
      await tx.insert(lessonSignatures).values({
        schoolId: ctx.schoolId,
        lessonId,
        teacherId: ctx.userId,
        role,
        substitutionId: signer.substitution?.id ?? null,
      });
      return {
        result: { id: lessonId },
        record: { action: 'lesson.sign', targetId: lessonId, details: { role } },
      };
    });
  }

  /** Withdraws one homework assignment; the lesson stays. */
  cancelAssignment(
    ctx: SchoolContext,
    assignmentId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, assignmentId));
      if (!row) throw notFound('assignment_not_found', 'Compito inesistente.');
      if (row.assignedBy !== ctx.userId && !(await mayAnnulOthersActs(tx, ctx))) {
        throw forbidden(
          'not_your_assignment',
          'Può annullare il compito solo chi l’ha assegnato, la presidenza o l’ufficio a cui la scuola lo permette.',
        );
      }
      await tx
        .update(homeworkAssignments)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(homeworkAssignments.id, assignmentId));
      return {
        result: { id: assignmentId },
        record: { action: 'homework.cancel', targetId: assignmentId, details: input },
      };
    });
  }

  /**
   * Corrects the topic of a lesson (REG-3): only a teacher whose signature stands, only within the
   * school's window after the day of the lesson. The text replaced is kept, with who replaced it
   * and when, in `lesson_topic_revisions`, written before the topic in the same transaction (a
   * trigger refuses a new topic without its previous version).
   */
  correctTopic(
    ctx: SchoolContext,
    lessonId: string,
    input: CorrectTopic,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      // Locked: a concurrent correction or cancellation waits, then the checks see its result.
      const lesson = await this.activeLesson(tx, lessonId, { forUpdate: true });
      const signers = await tx
        .select({ teacherId: lessonSignatures.teacherId })
        .from(lessonSignatures)
        .where(and(eq(lessonSignatures.lessonId, lessonId), isNull(lessonSignatures.cancelledAt)));
      const check = checkTopicCorrection({
        signedByCorrector: signers.some((s) => s.teacherId === ctx.userId),
        lessonDate: lesson.date,
        today: todayInItaly(),
        windowDays: await topicCorrectionDaysOf(tx),
        previousTopic: lesson.topic,
        topic: input.topic,
      });
      if (!check.ok) {
        if (check.reason === 'not_your_lesson')
          throw forbidden(
            'not_your_lesson',
            'Può correggere l’argomento solo chi ha firmato l’ora.',
          );
        if (check.reason === 'topic_correction_closed')
          throw unprocessable(
            'topic_correction_closed',
            'Il tempo per correggere l’argomento è finito: chiedi alla presidenza di annullare la lezione e riscriverla.',
          );
        throw unprocessable('topic_unchanged', 'L’argomento è già questo.');
      }
      await tx.insert(lessonTopicRevisions).values({
        id: newId('lessonTopicRevision'),
        schoolId: ctx.schoolId,
        lessonId,
        previousTopic: lesson.topic,
        revisedBy: ctx.userId,
      });
      await tx.update(lessons).set({ topic: input.topic }).where(eq(lessons.id, lessonId));
      return {
        result: { id: lessonId },
        record: {
          action: 'lesson.correct_topic',
          targetId: lessonId,
          details: { previousTopic: lesson.topic, topic: input.topic },
        },
      };
    });
  }

  cancelLesson(
    ctx: SchoolContext,
    lessonId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const lesson = await this.activeLesson(tx, lessonId);
      const signers = await tx
        .select({ teacherId: lessonSignatures.teacherId })
        .from(lessonSignatures)
        .where(eq(lessonSignatures.lessonId, lessonId));
      if (
        !signers.some((s) => s.teacherId === ctx.userId) &&
        !(await mayAnnulOthersActs(tx, ctx))
      ) {
        throw forbidden(
          'not_your_lesson',
          'Può annullare la lezione solo chi l’ha firmata, la presidenza o l’ufficio a cui la scuola lo permette.',
        );
      }
      await tx
        .update(lessons)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(lessons.id, lesson.id));
      return {
        result: { id: lessonId },
        record: { action: 'lesson.cancel', targetId: lessonId, details: input },
      };
    });
  }

  // ── Grades ─────────────────────────────────────────────────────────────────

  listGrades(
    ctx: SchoolContext,
    classGroupId: string,
    subjectId: string | undefined,
  ): Promise<Grade[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, todayInItaly(), subjectId);
      const rows = await tx
        .select({ grade: grades })
        .from(grades)
        .innerJoin(
          enrollments,
          and(
            eq(enrollments.studentId, grades.studentId),
            eq(enrollments.classGroupId, classGroupId),
          ),
        )
        .where(subjectId ? eq(grades.subjectId, subjectId) : undefined)
        .orderBy(asc(grades.date));
      return rows.map((r) => toGrade(r.grade));
    });
  }

  /** "6+" is read with this school's scale; the number is computed here, never by a client. */
  createGrade(ctx: SchoolContext, input: CreateGrade): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const id = await recordGrade(tx, ctx, input);
      return {
        result: { id },
        record: { action: 'grade.create', targetId: id, details: { studentId: input.studentId } },
      };
    });
  }

  cancelGrade(ctx: SchoolContext, gradeId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [grade] = await tx.select().from(grades).where(eq(grades.id, gradeId));
      if (!grade) throw notFound('grade_not_found', 'Voto inesistente.');
      if (grade.teacherId !== ctx.userId && !(await mayAnnulOthersActs(tx, ctx))) {
        throw forbidden(
          'not_your_grade',
          'Può annullare il voto solo chi l’ha dato, la presidenza o l’ufficio a cui la scuola lo permette.',
        );
      }
      await tx.update(grades).set(cancellationBy(ctx, input.reason)).where(eq(grades.id, gradeId));
      return {
        result: { id: gradeId },
        record: { action: 'grade.cancel', targetId: gradeId, details: input },
      };
    });
  }

  // ── Attendance ─────────────────────────────────────────────────────────────

  listAttendance(
    ctx: SchoolContext,
    classGroupId: string,
    from: string,
    to: string,
  ): Promise<AttendanceEvent[]> {
    return this.actions.read(ctx, async (tx) => {
      // Every day of the period is checked (SEC-9): a teacher reads the days of their posts in
      // the class, a substitute the day of the substitution, never the rest of the year.
      const days = await registerDaysIn(tx, ctx, classGroupId, from, to);
      if (days !== 'all' && days.length === 0)
        throw forbidden(
          'not_your_class',
          'Non hai una cattedra in questa classe per questa operazione.',
        );
      const rows = await tx
        .select({ event: attendanceEvents })
        .from(attendanceEvents)
        .innerJoin(
          enrollments,
          and(
            eq(enrollments.studentId, attendanceEvents.studentId),
            eq(enrollments.classGroupId, classGroupId),
            // The event of a day the student was in this class, not in a class before.
            lte(enrollments.startsOn, attendanceEvents.date),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, attendanceEvents.date)),
          ),
        )
        .where(and(gte(attendanceEvents.date, from), lte(attendanceEvents.date, to)))
        .orderBy(asc(attendanceEvents.date));
      return this.withJustified(
        tx,
        rows.map((r) => r.event).filter((e) => inSpans(days, e.date)),
      );
    });
  }

  /**
   * A late entry or an early exit carries its clock time and who authorised it; with the class
   * timetable and the bell times, minutes and hour are derived from the clock time.
   */
  createAttendanceEvent(
    ctx: SchoolContext,
    input: CreateAttendanceEvent,
  ): Promise<AttendanceCreated> {
    const id = newId('absence');
    return this.actions.write(ctx, async (tx) => {
      const classGroupId = await classOfStudent(tx, input.studentId, input.date);
      if (!classGroupId)
        throw badRequest(
          'student_not_enrolled',
          'Lo studente non è iscritto a una classe in quella data.',
        );
      await requireClassRegisterAccess(tx, ctx, classGroupId, input.date);
      await requireOpenDay(tx, classGroupId, input.date);
      const permission = input.standingPermissionId ? await this.permissionFor(tx, input) : null;
      if (permission && !input.clockTime) input.clockTime = permission.clockTime;
      // An early exit asked by the family (HYB-5): authorised by who asked, at the asked time
      // unless the clock says otherwise; a waiting request is accepted here.
      if (input.earlyExitRequestId && (permission || input.authorisation))
        throw badRequest(
          'authorisation_mismatch',
          'Con la richiesta della famiglia l’autorizzazione è la richiesta stessa.',
        );
      const familyRequest = input.earlyExitRequestId
        ? await applyEarlyExitRequest(tx, ctx, input.earlyExitRequestId, input)
        : null;
      if (familyRequest && !input.clockTime) input.clockTime = familyRequest.clockTime;
      const timed = input.kind === 'late_entry' || input.kind === 'early_exit';
      if (input.kind === 'absence' && input.minutes !== undefined) {
        throw badRequest('minutes_not_allowed', 'Un’assenza giornaliera non ha minuti.');
      }
      if (!timed && input.clockTime !== undefined)
        throw badRequest(
          'clock_time_not_allowed',
          'L’orario vale per ritardi e uscite anticipate.',
        );
      if (!timed && input.authorisation !== undefined)
        throw badRequest(
          'authorisation_not_allowed',
          'L’autorizzazione vale per ritardi e uscite anticipate.',
        );
      if (input.strict && timed && !permission && !familyRequest) {
        if (input.clockTime === undefined)
          throw badRequest('clock_time_required', 'Indica l’ora dell’entrata o dell’uscita.');
        if (input.authorisation === undefined)
          throw badRequest(
            'authorisation_required',
            'Indica chi ha autorizzato l’entrata o l’uscita: il docente, la presidenza o un genitore.',
          );
      }

      let minutes = input.minutes;
      let slot = input.slot;
      if (timed && input.clockTime !== undefined && (minutes === undefined || slot === undefined)) {
        const hours = await classHoursOn(tx, classGroupId, input.date);
        const clock = parseClock(input.clockTime) as number;
        if (hours) {
          minutes ??=
            missedMinutes(input.kind as 'late_entry' | 'early_exit', clock, hours) || undefined;
          slot ??= slotAtClock(clock, hours) ?? undefined;
        }
      }
      if (input.kind !== 'absence' && minutes === undefined) {
        throw badRequest(
          'minutes_required',
          input.clockTime
            ? 'Non si ricavano i minuti dall’orario della classe: indicali.'
            : 'Per ritardi, uscite e assenze orarie servono i minuti.',
        );
      }
      if (input.kind === 'hourly_absence' && slot !== undefined) {
        const away = await tx
          .select({ id: outOfClassActivities.id })
          .from(outOfClassActivities)
          .where(
            and(
              eq(outOfClassActivities.studentId, input.studentId),
              eq(outOfClassActivities.date, input.date),
              lte(outOfClassActivities.fromSlot, slot),
              gte(outOfClassActivities.toSlot, slot),
              isNull(outOfClassActivities.cancelledAt),
            ),
          )
          .limit(1);
        const onTrip = (await tripHoursOfStudents(tx, [input.studentId], input.date)).some(
          (t) => t.fromSlot <= slot && t.toSlot >= slot,
        );
        if (away.length > 0 || onTrip)
          throw unprocessable(
            'student_out_of_class',
            'In quell’ora lo studente è fuori classe per un’attività della scuola: è presente.',
          );
      }
      if (input.pickupDelegationId)
        await this.requireDelegationOn(tx, input.studentId, input.pickupDelegationId, input);
      const authorisation = permission
        ? { kind: 'standing_permission' as const, by: permission.grantedBy }
        : familyRequest
          ? { kind: 'guardian_request' as const, by: familyRequest.requestedBy }
          : input.authorisation
            ? await this.authoriser(tx, ctx, input.studentId, input.authorisation)
            : null;
      // The class leaves early that day: a minor without the family's visto stays (SUB-10).
      const warning =
        input.kind === 'early_exit'
          ? await individualExitWarning(tx, {
              studentId: input.studentId,
              classGroupId,
              date: input.date,
              clockTime: input.clockTime ?? null,
              byFamily:
                authorisation?.kind === 'standing_permission' ||
                authorisation?.kind === 'guardian_request' ||
                input.pickupDelegationId !== undefined,
            })
          : null;
      await tx.insert(attendanceEvents).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        date: input.date,
        kind: input.kind,
        slot: slot ?? null,
        minutes: minutes ?? null,
        clockTime: input.clockTime ?? null,
        authorisation: authorisation?.kind ?? null,
        authorisedBy: authorisation?.by ?? null,
        standingPermissionId: permission?.id ?? null,
        pickupDelegationId: input.pickupDelegationId ?? null,
        earlyExitRequestId: input.earlyExitRequestId ?? null,
        recordedBy: ctx.userId,
      });
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'absence',
        targetId: id,
        studentId: input.studentId,
        userIds: await familyOf(tx, [input.studentId], input.date),
      });
      return {
        result: warning ? { id, warning } : { id },
        record: {
          action: 'attendance.create',
          targetId: id,
          details: {
            kind: input.kind,
            derived: input.minutes === undefined && minutes !== undefined,
            authorisation: authorisation?.kind ?? null,
            // The delegation by id only: the delegate's name and document stay out of the log.
            pickupDelegationId: input.pickupDelegationId ?? null,
            earlyExitRequestId: input.earlyExitRequestId ?? null,
            ...(warning ? { warning } : {}),
          },
        },
      };
    });
  }

  /**
   * The delegation used at an early exit: of this student, standing and valid that day, while
   * the student is a minor, given by a guardian not excluded since. Anything else is refused.
   */
  private async requireDelegationOn(
    tx: TenantTransaction,
    studentId: string,
    delegationId: string,
    input: { kind: string; date: string },
  ) {
    if (input.kind !== 'early_exit')
      throw badRequest('delegation_not_allowed', 'La delega si indica per un’uscita anticipata.');
    const [row] = await tx
      .select({ d: pickupDelegations, birthDate: students.birthDate })
      .from(pickupDelegations)
      .innerJoin(students, eq(students.id, pickupDelegations.studentId))
      .where(eq(pickupDelegations.id, delegationId));
    const valid =
      row &&
      row.d.studentId === studentId &&
      !row.d.cancelledAt &&
      row.d.validFrom <= input.date &&
      (row.d.validTo === null || row.d.validTo >= input.date) &&
      !isAdult(row.birthDate, input.date);
    if (!valid)
      throw unprocessable(
        'delegation_not_valid',
        'La delega non è di questo studente o non vale in questa data.',
      );
    const [excluded] = await tx
      .select({ id: guardianships.id })
      .from(guardianships)
      .where(
        and(
          eq(guardianships.studentId, studentId),
          eq(guardianships.userId, row.d.grantedBy),
          eq(guardianships.accessDenied, true),
        ),
      );
    if (excluded)
      throw unprocessable(
        'delegation_not_valid',
        'La delega non è di questo studente o non vale in questa data.',
      );
  }

  cancelAttendanceEvent(
    ctx: SchoolContext,
    eventId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [event] = await tx
        .select()
        .from(attendanceEvents)
        .where(eq(attendanceEvents.id, eventId));
      if (!event) throw notFound('attendance_not_found', 'Evento inesistente.');
      if (event.recordedBy !== ctx.userId && !(await mayAnnulOthersActs(tx, ctx))) {
        throw forbidden(
          'not_your_record',
          'Può annullare solo chi l’ha registrato, la presidenza o l’ufficio a cui la scuola lo permette.',
        );
      }
      await tx
        .update(attendanceEvents)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(attendanceEvents.id, eventId));
      return {
        result: { id: eventId },
        record: { action: 'attendance.cancel', targetId: eventId, details: input },
      };
    });
  }

  // ── Justifications ─────────────────────────────────────────────────────────

  /**
   * A guardian allowed to justify, the student when of age, or staff of the class (a paper
   * justification brought to school) may justify. The school's choice decides where (HYB-4): with
   * the booklet only the family has no button; with the register only no paper is recorded.
   */
  createJustification(ctx: SchoolContext, input: CreateJustification): Promise<CreatedResponse> {
    const id = newId('justification');
    return this.actions.write(ctx, async (tx) => {
      const [event] = await tx
        .select()
        .from(attendanceEvents)
        .where(eq(attendanceEvents.id, input.attendanceEventId));
      if (!event || event.cancelledAt)
        throw notFound('attendance_not_found', 'Evento inesistente o annullato.');
      if (event.standingPermissionId)
        throw unprocessable(
          'justification_not_required',
          'L’evento rientra in un permesso permanente: non serve giustificarlo.',
        );
      const by = await this.requireMayJustify(tx, ctx, event.studentId, event.date);
      const source = await justificationSource(tx, by, event, input.paper);
      const existing = await tx
        .select({ id: justifications.id })
        .from(justifications)
        .where(
          and(eq(justifications.attendanceEventId, event.id), isNull(justifications.cancelledAt)),
        );
      if (existing.length > 0)
        throw badRequest('already_justified', 'L’evento è già giustificato.');
      // A sporting motive (PLAN-8): for a recognised student-athlete, if the school says so.
      if (input.motive) {
        const motiveCheck = checkSportMotive({
          motive: input.motive,
          athlete: await isStudentAthleteOn(tx, event.studentId, event.date),
          options: await studentAthleteOptionsOf(tx),
        });
        if (!motiveCheck.ok)
          throw unprocessable(
            'not_student_athlete',
            'Il motivo sportivo è per gli studenti-atleti riconosciuti dalla scuola.',
          );
      }
      await tx.insert(justifications).values({
        id,
        schoolId: ctx.schoolId,
        attendanceEventId: event.id,
        justifiedBy: ctx.userId,
        reason: input.reason,
        motive: input.motive ?? null,
        ...source,
      });
      // The reason stays out of the audit log: it may speak of health.
      const { signedByGuardianId, ...paper } = source;
      return {
        result: { id },
        record: {
          action: 'justification.create',
          targetId: id,
          details: {
            ...paper,
            signedByGuardianId,
            ...(input.motive ? { motive: input.motive } : {}),
          },
        },
      };
    });
  }

  /**
   * Cancels a justification with a reason (HYB-4: a paper one recorded by mistake, a booklet page
   * not signed): staff of the class register, or who wrote it while not yet accepted. Never
   * deleted; the absence is to justify again.
   */
  cancelJustification(
    ctx: SchoolContext,
    justificationId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ justification: justifications, event: attendanceEvents })
        .from(justifications)
        .innerJoin(attendanceEvents, eq(attendanceEvents.id, justifications.attendanceEventId))
        .where(eq(justifications.id, justificationId));
      if (!row || row.justification.cancelledAt)
        throw notFound('justification_not_found', 'Giustificazione inesistente o già annullata.');
      const ownPending =
        row.justification.justifiedBy === ctx.userId && !row.justification.acceptedAt;
      if (!ownPending) {
        const classGroupId = await classOfStudent(tx, row.event.studentId, row.event.date);
        if (!classGroupId)
          throw badRequest('student_not_enrolled', 'Lo studente non era iscritto in quella data.');
        await requireClassRegisterAccess(tx, ctx, classGroupId, row.event.date);
      }
      await tx
        .update(justifications)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(justifications.id, justificationId));
      return {
        result: { id: justificationId },
        record: { action: 'justification.cancel', targetId: justificationId, details: input },
      };
    });
  }

  acceptJustification(
    ctx: SchoolContext,
    justificationId: string,
    input: AcceptJustification,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ justification: justifications, event: attendanceEvents })
        .from(justifications)
        .innerJoin(attendanceEvents, eq(attendanceEvents.id, justifications.attendanceEventId))
        .where(eq(justifications.id, justificationId));
      if (!row || row.justification.cancelledAt)
        throw notFound('justification_not_found', 'Giustificazione inesistente.');
      const classGroupId = await classOfStudent(tx, row.event.studentId, row.event.date);
      if (!classGroupId)
        throw badRequest('student_not_enrolled', 'Lo studente non era iscritto in quella data.');
      await requireClassRegisterAccess(tx, ctx, classGroupId, row.event.date);
      // The derogation is the council's: its coordinator or the presidenza, never the office (SEC-7).
      if (
        input.countsAsDerogation &&
        !mayOverrideRegister(ctx) &&
        !(await isClassCoordinator(tx, ctx, classGroupId, todayInItaly()))
      ) {
        throw forbidden(
          'derogation_requires_coordinator',
          'La deroga la riconosce il coordinatore o la presidenza.',
        );
      }
      // The derogations are the teachers' board's (DPR 122/2009, art. 14, c. 7): the deliberation,
      // when cited, must be an approved one of the board.
      if (input.deliberationId)
        await requireAuthorisingDeliberation(tx, input.deliberationId, ['teachers_board']);
      // Acceptance and derogation are one act; the trigger refuses any later change.
      await tx
        .update(justifications)
        .set({
          acceptedBy: ctx.userId,
          acceptedAt: new Date(),
          countsAsDerogation: input.countsAsDerogation,
        })
        .where(eq(justifications.id, justificationId));
      if (input.deliberationId)
        await linkDeliberation(tx, ctx, input.deliberationId, 'justification', justificationId);
      return {
        result: { id: justificationId },
        record: { action: 'justification.accept', targetId: justificationId, details: input },
      };
    });
  }

  // ── Notes ──────────────────────────────────────────────────────────────────

  listNotes(ctx: SchoolContext, classGroupId: string): Promise<Note[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, todayInItaly());
      const rows = await tx
        .select()
        .from(notes)
        .where(eq(notes.classGroupId, classGroupId))
        .orderBy(asc(notes.date));
      return this.withNoteStudents(tx, rows);
    });
  }

  createNote(ctx: SchoolContext, input: CreateNote): Promise<CreatedResponse> {
    const id = newId('note');
    return this.actions.write(ctx, async (tx) => {
      await requireClassRegisterWrite(tx, ctx, input.classGroupId, input.date);
      // The school's category decides the kind and, if the author says nothing, the visibility.
      const category = input.categoryId ? await activeCategoryOf(tx, input.categoryId) : null;
      const kindOf = noteKindOf(input.kind, category);
      if (!kindOf.ok)
        throw unprocessable(
          kindOf.reason === 'kind_mismatch' ? 'note_kind_mismatch' : 'note_kind_required',
          kindOf.reason === 'kind_mismatch'
            ? 'Il tipo della nota non è quello della sua categoria.'
            : 'Scegli il tipo o la categoria della nota.',
        );
      const visibleToFamily = input.visibleToFamily ?? category?.visibleToFamily ?? true;
      const studentIds = [...new Set(input.studentIds)];
      if (studentIds.length > 0) {
        const enrolled = await tx
          .select({ studentId: enrollments.studentId })
          .from(enrollments)
          .where(
            and(
              eq(enrollments.classGroupId, input.classGroupId),
              inArray(enrollments.studentId, studentIds),
              lte(enrollments.startsOn, input.date),
              or(isNull(enrollments.endsOn), gte(enrollments.endsOn, input.date)),
            ),
          );
        if (enrolled.length !== studentIds.length) {
          throw badRequest(
            'student_not_in_class',
            'Ogni studente della nota deve essere iscritto alla classe.',
          );
        }
      }
      await tx.insert(notes).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId: input.classGroupId,
        kind: kindOf.kind,
        categoryId: category?.id ?? null,
        date: input.date,
        text: input.text,
        authorId: ctx.userId,
        visibleToFamily,
      });
      if (visibleToFamily) {
        const about = studentIds.length
          ? studentIds
          : (
              await tx
                .select({ studentId: enrollments.studentId })
                .from(enrollments)
                .where(
                  and(
                    eq(enrollments.classGroupId, input.classGroupId),
                    lte(enrollments.startsOn, input.date),
                    or(isNull(enrollments.endsOn), gte(enrollments.endsOn, input.date)),
                  ),
                )
            ).map((e) => e.studentId);
        await notify(tx, ctx.userId, ctx.schoolId, {
          kind: 'note',
          targetId: id,
          userIds: await familyOf(tx, about, input.date),
        });
      }
      if (studentIds.length > 0) {
        await tx
          .insert(noteStudents)
          .values(
            studentIds.map((studentId) => ({ schoolId: ctx.schoolId, noteId: id, studentId })),
          );
      }
      return {
        result: { id },
        record: {
          action: 'note.create',
          targetId: id,
          details: { kind: kindOf.kind, categoryId: category?.id ?? null },
        },
      };
    });
  }

  cancelNote(ctx: SchoolContext, noteId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [note] = await tx.select().from(notes).where(eq(notes.id, noteId));
      if (!note) throw notFound('note_not_found', 'Nota inesistente.');
      if (note.authorId !== ctx.userId && !(await mayAnnulOthersActs(tx, ctx))) {
        throw forbidden(
          'not_your_note',
          'Può annullare la nota solo chi l’ha scritta, la presidenza o l’ufficio a cui la scuola lo permette.',
        );
      }
      await tx.update(notes).set(cancellationBy(ctx, input.reason)).where(eq(notes.id, noteId));
      return {
        result: { id: noteId },
        record: { action: 'note.cancel', targetId: noteId, details: input },
      };
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /**
   * The standing permission an event falls under: of the student, of the same kind, valid that
   * day, and with no other authorisation asked for.
   */
  private async permissionFor(tx: Tx, input: CreateAttendanceEvent) {
    if (input.authorisation)
      throw badRequest(
        'authorisation_not_allowed',
        'Con un permesso permanente l’autorizzazione è già data.',
      );
    const [row] = await tx
      .select()
      .from(standingPermissions)
      .where(eq(standingPermissions.id, input.standingPermissionId as string));
    if (
      !row ||
      row.cancelledAt ||
      row.studentId !== input.studentId ||
      row.kind !== input.kind ||
      !permissionAppliesOn(row, input.date)
    )
      throw badRequest(
        'permission_not_applicable',
        'Il permesso non vale per questo studente, per questo tipo o in questo giorno.',
      );
    return { ...row, clockTime: formatClock(parseClock(row.clockTime) as number) };
  }

  /**
   * Who authorised a late entry or an early exit. `teacher`: the person recording. `admin`: a
   * member of the presidenza (the person recording, if they are). `guardian_request`: a guardian
   * of the student, named.
   */
  private async authoriser(
    tx: Tx,
    ctx: SchoolContext,
    studentId: string,
    input: NonNullable<CreateAttendanceEvent['authorisation']>,
  ): Promise<{ kind: AttendanceAuthorisation; by: string }> {
    if (input.kind === 'teacher') {
      if (input.by && input.by !== ctx.userId)
        throw badRequest('authoriser_mismatch', 'Il docente che autorizza è chi registra.');
      return { kind: 'teacher', by: ctx.userId };
    }
    if (input.kind === 'admin') {
      const by = input.by ?? (hasAnyRole(ctx, PRESIDENZA_ROLES) ? ctx.userId : undefined);
      if (!by) throw badRequest('authoriser_required', 'Indica chi della presidenza autorizza.');
      const rows = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.userId, by), inArray(memberships.role, [...PRESIDENZA_ROLES])))
        .limit(1);
      if (rows.length === 0)
        throw badRequest('authoriser_not_admin', 'Chi autorizza deve essere della presidenza.');
      return { kind: 'admin', by };
    }
    if (!input.by) throw badRequest('authoriser_required', 'Indica il genitore che lo chiede.');
    const rows = await tx
      .select({ id: guardianships.id })
      .from(guardianships)
      .where(
        and(
          eq(guardianships.studentId, studentId),
          eq(guardianships.userId, input.by),
          eq(guardianships.accessDenied, false),
        ),
      )
      .limit(1);
    if (rows.length === 0)
      throw badRequest(
        'not_a_guardian',
        'Chi lo chiede non è un genitore o tutore dello studente.',
      );
    return { kind: 'guardian_request', by: input.by };
  }

  /**
   * In which capacity the signed-in teacher may sign an hour of a class: their teaching posts
   * there (the role comes from them), or else a standing substitution for that very hour.
   * In an hour they anticipate (SUB-8), `anticipation` is set, and as the school chose they sign
   * with their posts (`own_subject`) or as the substitute (`substitution` set too).
   * `null`: they may not sign (an administrator records without signing).
   */
  private async signerFor(
    tx: Tx,
    ctx: SchoolContext,
    classGroupId: string,
    date: string,
    slot: number,
  ) {
    if (!hasAnyRole(ctx, ['teacher', 'class_coordinator'])) return null;
    const posts = await postsInClass(tx, ctx.userId, classGroupId, date);
    const substitution = await standingSubstitution(tx, ctx.userId, classGroupId, date, slot);
    if (substitution?.kind === 'anticipation' && posts.length > 0) {
      const { anticipationSignature } = await coverOptionsOf(tx);
      return {
        posts,
        substitution: anticipationSignature === 'substitute' ? substitution : null,
        anticipation: substitution,
        anticipationSignature,
      };
    }
    if (posts.length > 0) return { posts, substitution: null, anticipation: null };
    return substitution ? { posts, substitution, anticipation: null } : null;
  }

  /** The role of a signature by `signer` on a lesson of `subjectId`. */
  private roleOf(
    signer: NonNullable<Awaited<ReturnType<RegisterService['signerFor']>>>,
    subjectId: string,
  ): SignatureRole {
    if (signer.substitution) return 'substitute';
    return signatureRoleFor(signer.posts, subjectId) ?? 'curricular';
  }

  private async activeLesson(tx: Tx, lessonId: string, opts: { forUpdate?: boolean } = {}) {
    const query = tx.select().from(lessons).where(eq(lessons.id, lessonId));
    const [lesson] = await (opts.forUpdate ? query.for('update') : query);
    if (!lesson) throw notFound('lesson_not_found', 'Lezione inesistente.');
    if (lesson.cancelledAt) throw badRequest('lesson_cancelled', 'La lezione è annullata.');
    return lesson;
  }

  private async requireMayJustify(
    tx: Tx,
    ctx: SchoolContext,
    studentId: string,
    date: string,
  ): Promise<'staff' | 'family'> {
    if (hasAnyRole(ctx, STAFF_ROLES)) {
      const classGroupId = await classOfStudent(tx, studentId, date);
      if (
        isAdmin(ctx) ||
        (classGroupId && (await teachesClass(tx, ctx.userId, classGroupId, date)))
      )
        return 'staff';
    }
    const relation = await relationToStudent(tx, ctx, studentId, todayInItaly());
    if (
      relation === 'guardian' &&
      (await guardianMayAct(tx, ctx.userId, studentId, 'justify', todayInItaly()))
    )
      return 'family';
    if (relation === 'self') {
      const [student] = await tx
        .select({ birthDate: students.birthDate })
        .from(students)
        .where(eq(students.id, studentId));
      if (student && isAdult(student.birthDate, date)) return 'family';
    }
    throw forbidden('may_not_justify', 'Non puoi giustificare per questo studente.');
  }

  private async withJustified(
    tx: Tx,
    rows: (typeof attendanceEvents.$inferSelect)[],
  ): Promise<AttendanceEvent[]> {
    const standing = await standingJustifications(
      tx,
      rows.map((r) => r.id),
    );
    return rows.map((row) => toAttendanceEvent(row, standing.get(row.id) ?? null));
  }

  private async withNoteStudents(tx: Tx, rows: (typeof notes.$inferSelect)[]): Promise<Note[]> {
    const links = rows.length
      ? await tx
          .select()
          .from(noteStudents)
          .where(
            inArray(
              noteStudents.noteId,
              rows.map((r) => r.id),
            ),
          )
      : [];
    const categories = await categoriesById(tx);
    return rows.map((row) =>
      toNote(
        row,
        links.filter((l) => l.noteId === row.id).map((l) => l.studentId),
        categories,
      ),
    );
  }
}

export function toGrade(row: typeof grades.$inferSelect): Grade {
  return {
    id: row.id,
    studentId: row.studentId,
    subjectId: row.subjectId,
    teacherId: row.teacherId,
    date: row.date,
    kind: row.kind,
    written: row.written,
    spoken: spokenGrade(row.written),
    value: Number(row.value),
    weight: Number(row.weight),
    comment: row.comment,
    visibleToFamily: row.visibleToFamily,
    cancellation: cancellationOf(row),
  };
}

/** An attendance event with its standing justification, if any (HYB-4: where it came from). */
export function toAttendanceEvent(
  row: typeof attendanceEvents.$inferSelect,
  justification: JustificationSummary | null,
): AttendanceEvent {
  return {
    id: row.id,
    studentId: row.studentId,
    date: row.date,
    kind: row.kind,
    slot: row.slot,
    minutes: row.minutes,
    clockTime: row.clockTime ? formatClock(parseClock(row.clockTime) as number) : null,
    authorisation:
      row.authorisation && row.authorisedBy
        ? { kind: row.authorisation, by: row.authorisedBy }
        : null,
    standingPermissionId: row.standingPermissionId,
    pickupDelegationId: row.pickupDelegationId,
    earlyExitRequestId: row.earlyExitRequestId,
    requiresJustification: row.standingPermissionId === null,
    justified: justification !== null,
    justification,
    cancellation: cancellationOf(row),
  };
}

/** 18 years old on `date` (both YYYY-MM-DD). */

/** The grade scale of the school of the transaction, to read "6+" as a number. */
export async function gradeScaleOf(tx: Tx) {
  const [school] = await tx.select().from(schools);
  return {
    ...DEFAULT_GRADE_SCALE,
    plusValue: Number(school?.gradePlusValue ?? DEFAULT_GRADE_SCALE.plusValue),
    minusValue: Number(school?.gradeMinusValue ?? DEFAULT_GRADE_SCALE.minusValue),
  };
}

/**
 * Marks only where the level of the class evaluates everyday tests in tenths (ORD-8): with
 * judgements the teacher chooses a judgement (`POST /judgements`), in the infanzia nothing.
 */
async function requireMarksInClass(tx: Tx, classGroupId: string): Promise<void> {
  const found = await classRulesOf(tx, classGroupId);
  if (!found || found.rules.dailyEvaluation === 'tenths') return;
  throw unprocessable(
    'grades_not_for_this_class',
    found.rules.dailyEvaluation === 'judgements'
      ? 'In questa classe le prove si valutano con i giudizi: scegli un giudizio.'
      : 'In questo ordine di scuola le prove non si valutano.',
  );
}

/** Reads a written grade with the school's scale, or the API error the teacher sees. */
export function parseGradeOrThrow(
  written: string,
  scale: Awaited<ReturnType<typeof gradeScaleOf>>,
) {
  const parsed = parseGrade(written, scale);
  if (!parsed.ok)
    throw unprocessable(`grade_${parsed.reason}`, GRADE_PARSE_MESSAGES[parsed.reason]);
  return parsed;
}

/**
 * Writes a grade in the transaction of the caller (a grade of the register, or a confirmed
 * proposal of PRV-2) after checking who may give it, and tells the family. The caller audits it.
 */
export async function recordGrade(
  tx: Tx,
  ctx: SchoolContext,
  input: CreateGrade,
  id: string = newId('grade'),
): Promise<string> {
  const classGroupId = await classOfStudent(tx, input.studentId, input.date);
  if (!classGroupId)
    throw badRequest(
      'student_not_enrolled',
      'Lo studente non è iscritto a una classe in quella data.',
    );
  await requireClassRegisterWrite(tx, ctx, classGroupId, input.date, input.subjectId);
  await requireMarksInClass(tx, classGroupId);
  const parsed = parseGradeOrThrow(input.written, await gradeScaleOf(tx));
  await tx.insert(grades).values({
    id,
    schoolId: ctx.schoolId,
    studentId: input.studentId,
    subjectId: input.subjectId,
    teacherId: ctx.userId,
    date: input.date,
    kind: input.kind,
    written: parsed.written,
    value: parsed.value.toFixed(2),
    weight: input.weight.toFixed(2),
    comment: input.comment ?? null,
    visibleToFamily: input.visibleToFamily,
  });
  if (input.visibleToFamily)
    await notify(tx, ctx.userId, ctx.schoolId, {
      kind: 'grade',
      targetId: id,
      studentId: input.studentId,
      userIds: await familyOf(tx, [input.studentId], input.date),
    });
  return id;
}
