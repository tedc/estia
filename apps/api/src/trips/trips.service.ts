import { Injectable } from '@nestjs/common';
import type {
  AddTripCompanion,
  AddTripParticipant,
  AskTripAuthorisation,
  CancelRequest,
  CompanionHours,
  CreatedResponse,
  CreateFieldTrip,
  FieldTrip,
  FieldTripSummary,
  RecordCompanionHours,
} from '@registro/contracts';
import {
  consentRequests,
  consentResponses,
  enrollments,
  fieldTripClasses,
  fieldTrips,
  memberships,
  schools,
  schoolYears,
  studentPlans,
  students,
  type TenantTransaction,
  tripCompanionHours,
  tripCompanions,
  tripParticipants,
  users,
} from '@registro/db';
import {
  checkTrip,
  checkTripApproval,
  commitmentProgress,
  committedCompanions,
  newId,
  requiredCompanions,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import {
  classOfStudent,
  hasAnyRole,
  isAdmin,
  PRESIDENZA_ROLES,
  requireAnyRole,
  requireClassReadAccess,
  STAFF_ADMIN_ROLES,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { publishConsentForm } from '../consents/consents.service';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import {
  companionCommitmentPolicyOf,
  disabilityCompanionRatioOf,
} from '../school-settings/criteria';
import { commitmentTraces } from './commitment-traces';

const REFUSALS = {
  dates_out_of_order: 'La fine non può precedere l’inizio.',
  outside_school_year: 'Le date devono stare nell’anno scolastico.',
  slots_invalid: 'Le ore si indicano solo per un’uscita di un giorno, dalla prima all’ultima.',
  no_authorised_participants: 'Nessun partecipante ha ancora l’autorizzazione.',
  not_enough_companions: 'Gli accompagnatori non bastano per i partecipanti autorizzati.',
  extra_companion_required:
    'Servono accompagnatori in più per i partecipanti con disabilità, come stabilito dalla scuola: aggiungili prima di approvare.',
  companion_commitment_missing:
    'Non tutti gli accompagnatori richiesti hanno assunto l’obbligo di vigilanza, nel registro o sul foglio firmato.',
} as const;

type Trip = typeof fieldTrips.$inferSelect;

/**
 * Field trips and study trips: proposed by a teacher of the classes (or the administration),
 * participants from the classes, companions, the families' authorisation as a consent form,
 * approval by the presidenza. Approved, they move participants out of class (present) and take
 * the class hours off the teacher cockpit.
 */
@Injectable()
export class TripsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateFieldTrip): Promise<CreatedResponse> {
    const id = newId('fieldTrip');
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx
        .select()
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const check = checkTrip(
        {
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          fromSlot: input.fromSlot ?? null,
          toSlot: input.toSlot ?? null,
        },
        year,
      );
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      const classIds = [...new Set(input.classGroupIds)];
      for (const classGroupId of classIds) await this.requireOrganiser(tx, ctx, classGroupId);
      await tx.insert(fieldTrips).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        kind: input.kind,
        title: input.title,
        destination: input.destination,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        fromSlot: input.fromSlot ?? null,
        toSlot: input.toSlot ?? null,
        organiserId: ctx.userId,
      });
      await tx
        .insert(fieldTripClasses)
        .values(
          classIds.map((classGroupId) => ({ schoolId: ctx.schoolId, tripId: id, classGroupId })),
        );
      const enrolled = await tx
        .select({ studentId: enrollments.studentId })
        .from(enrollments)
        .where(
          and(
            inArray(enrollments.classGroupId, classIds),
            lte(enrollments.startsOn, input.startsOn),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, input.startsOn)),
          ),
        );
      const studentIds = [...new Set(enrolled.map((e) => e.studentId))];
      if (studentIds.length)
        await tx.insert(tripParticipants).values(
          studentIds.map((studentId) => ({
            id: newId('tripParticipant'),
            schoolId: ctx.schoolId,
            tripId: id,
            studentId,
            addedBy: ctx.userId,
          })),
        );
      return {
        result: { id },
        record: {
          action: 'field_trip.create',
          targetId: id,
          details: { classIds, participants: studentIds.length, kind: input.kind },
        },
      };
    });
  }

  addParticipant(
    ctx: SchoolContext,
    tripId: string,
    input: AddTripParticipant,
  ): Promise<CreatedResponse> {
    const id = newId('tripParticipant');
    return this.actions.write(ctx, async (tx) => {
      const trip = await this.editable(tx, ctx, tripId);
      const classGroupId = await classOfStudent(tx, input.studentId, trip.startsOn);
      if (!classGroupId) throw badRequest('student_not_enrolled', 'Lo studente non è iscritto.');
      // A participant comes from the classes of the trip: an organiser does not reach into others.
      const [ofTrip] = await tx
        .select({ classGroupId: fieldTripClasses.classGroupId })
        .from(fieldTripClasses)
        .where(
          and(eq(fieldTripClasses.tripId, tripId), eq(fieldTripClasses.classGroupId, classGroupId)),
        );
      if (!ofTrip)
        throw unprocessable(
          'student_not_in_trip_classes',
          'Lo studente non è di una classe dell’uscita.',
        );
      await tx.insert(tripParticipants).values({
        id,
        schoolId: ctx.schoolId,
        tripId,
        studentId: input.studentId,
        addedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'field_trip.participant', targetId: id, details: { tripId, ...input } },
      };
    });
  }

  removeParticipant(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(tripParticipants).where(eq(tripParticipants.id, id));
      if (!row) throw notFound('trip_participant_not_found', 'Partecipante inesistente.');
      await this.organised(tx, ctx, row.tripId);
      await tx
        .update(tripParticipants)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(tripParticipants.id, id));
      return {
        result: { id },
        record: { action: 'field_trip.participant_cancel', targetId: id, details: input },
      };
    });
  }

  addCompanion(
    ctx: SchoolContext,
    tripId: string,
    input: AddTripCompanion,
  ): Promise<CreatedResponse> {
    const id = newId('tripCompanion');
    return this.actions.write(ctx, async (tx) => {
      const trip = await this.editable(tx, ctx, tripId);
      // A teacher of the school on the days of the trip: not one who has left.
      const staff = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, input.teacherId),
            inArray(memberships.role, ['teacher', 'class_coordinator']),
            or(isNull(memberships.endsOn), gte(memberships.endsOn, trip.endsOn)),
          ),
        )
        .limit(1);
      if (staff.length === 0)
        throw badRequest('not_a_teacher', 'Accompagna un docente della scuola.');
      await tx.insert(tripCompanions).values({
        id,
        schoolId: ctx.schoolId,
        tripId,
        teacherId: input.teacherId,
        addedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'field_trip.companion', targetId: id, details: { tripId, ...input } },
      };
    });
  }

  removeCompanion(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(tripCompanions).where(eq(tripCompanions.id, id));
      if (!row) throw notFound('trip_companion_not_found', 'Accompagnatore inesistente.');
      await this.organised(tx, ctx, row.tripId);
      await tx
        .update(tripCompanions)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(tripCompanions.id, id));
      return {
        result: { id },
        record: { action: 'field_trip.companion_cancel', targetId: id, details: input },
      };
    });
  }

  /** The families' authorisation, as a consent form for the participants (once per trip). */
  askAuthorisation(
    ctx: SchoolContext,
    tripId: string,
    input: AskTripAuthorisation,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const trip = await this.organised(tx, ctx, tripId);
      if (trip.consentFormId)
        throw unprocessable('authorisation_asked', 'L’autorizzazione è già stata chiesta.');
      const participants = await this.standingParticipants(tx, tripId);
      const form = await publishConsentForm(tx, ctx, {
        kind: 'authorisation',
        title: `Autorizzazione: ${trip.title}`,
        body: input.body,
        deadline: input.deadline,
        studentIds: participants.map((p) => p.studentId),
        notify: true,
      });
      await tx.update(fieldTrips).set({ consentFormId: form.id }).where(eq(fieldTrips.id, tripId));
      return {
        result: { id: form.id },
        record: {
          action: 'field_trip.authorisation',
          targetId: tripId,
          details: { consentFormId: form.id },
        },
      };
    });
  }

  approve(ctx: SchoolContext, tripId: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const trip = await this.trip(tx, tripId);
      if (trip.cancelledAt) throw unprocessable('trip_cancelled', 'L’uscita è annullata.');
      if (trip.approvedAt) throw unprocessable('trip_approved', 'L’uscita è già approvata.');
      const detail = await this.detail(tx, trip);
      const authorised = detail.participants.filter((p) => p.authorisation === 'accepted');
      // Only a count: who has a PEI is never in the answer.
      const withPei = authorised.length
        ? await tx
            .selectDistinct({ studentId: studentPlans.studentId })
            .from(studentPlans)
            .innerJoin(schoolYears, eq(schoolYears.id, studentPlans.schoolYearId))
            .where(
              and(
                inArray(
                  studentPlans.studentId,
                  authorised.map((p) => p.studentId),
                ),
                eq(studentPlans.kind, 'pei'),
                lte(schoolYears.startsOn, trip.startsOn),
                gte(schoolYears.endsOn, trip.startsOn),
              ),
            )
        : [];
      const check = checkTripApproval({
        authorised: authorised.length,
        companions: detail.companions.length,
        studentsPerCompanion: detail.studentsPerCompanion,
        withDisability: withPei.length,
        disabilityCompanionRatio: await disabilityCompanionRatioOf(tx),
        // The school approves only once the companions needed took on the duty (HYB-2).
        ...(detail.commitment?.beforeApproval
          ? { committed: detail.committedCompanions ?? 0 }
          : {}),
      });
      if (!check.ok) throw unprocessable(check.reason, REFUSALS[check.reason]);
      await tx
        .update(fieldTrips)
        .set({ approvedAt: new Date(), approvedBy: ctx.userId })
        .where(eq(fieldTrips.id, tripId));
      return { result: { id: tripId }, record: { action: 'field_trip.approve', targetId: tripId } };
    });
  }

  cancel(ctx: SchoolContext, tripId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await this.organised(tx, ctx, tripId);
      await tx
        .update(fieldTrips)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(fieldTrips.id, tripId));
      return {
        result: { id: tripId },
        record: { action: 'field_trip.cancel', targetId: tripId, details: input },
      };
    });
  }

  get(ctx: SchoolContext, tripId: string): Promise<FieldTrip> {
    return this.actions.read(ctx, async (tx) => {
      const trip = await this.trip(tx, tripId);
      const classIds = await this.classesOf(tx, tripId);
      if (!isAdmin(ctx) && trip.organiserId !== ctx.userId) {
        let ok = false;
        for (const c of classIds)
          if (
            hasAnyRole(ctx, ['teacher', 'class_coordinator']) &&
            (await teachesClass(tx, ctx.userId, c, todayInItaly()))
          )
            ok = true;
        if (!ok) throw forbidden('not_your_trip', 'Il dettaglio lo vedono i docenti delle classi.');
      }
      return this.detail(tx, trip);
    });
  }

  /** The trips of a class, for the class and its families. */
  forClass(ctx: SchoolContext, classGroupId: string): Promise<FieldTripSummary[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      const rows = await tx
        .select({ trip: fieldTrips })
        .from(fieldTripClasses)
        .innerJoin(fieldTrips, eq(fieldTrips.id, fieldTripClasses.tripId))
        .where(eq(fieldTripClasses.classGroupId, classGroupId))
        .orderBy(desc(fieldTrips.startsOn));
      const result: FieldTripSummary[] = [];
      for (const { trip } of rows) result.push(summaryOf(trip, await this.classesOf(tx, trip.id)));
      return result;
    });
  }

  private async detail(tx: TenantTransaction, trip: Trip): Promise<FieldTrip> {
    const participants = await tx
      .select({ row: tripParticipants, student: students })
      .from(tripParticipants)
      .innerJoin(students, eq(students.id, tripParticipants.studentId))
      .where(and(eq(tripParticipants.tripId, trip.id), isNull(tripParticipants.cancelledAt)))
      .orderBy(asc(students.familyName), asc(students.givenName));
    const answers = trip.consentFormId
      ? await tx
          .select({ studentId: consentRequests.studentId, answer: consentResponses.answer })
          .from(consentRequests)
          .innerJoin(
            consentResponses,
            and(
              eq(consentResponses.requestId, consentRequests.id),
              isNull(consentResponses.cancelledAt),
            ),
          )
          .where(eq(consentRequests.formId, trip.consentFormId))
      : [];
    const companions = await tx
      .select({ row: tripCompanions, displayName: users.displayName })
      .from(tripCompanions)
      .innerJoin(users, eq(users.id, tripCompanions.teacherId))
      .where(and(eq(tripCompanions.tripId, trip.id), isNull(tripCompanions.cancelledAt)));
    const [school] = await tx.select({ ratio: schools.studentsPerCompanion }).from(schools);
    const ratio = school?.ratio ?? 15;
    const enrolled = participants.length
      ? await tx
          .select({ studentId: enrollments.studentId, classGroupId: enrollments.classGroupId })
          .from(enrollments)
          .where(
            and(
              inArray(
                enrollments.studentId,
                participants.map((p) => p.student.id),
              ),
              lte(enrollments.startsOn, trip.startsOn),
              or(isNull(enrollments.endsOn), gte(enrollments.endsOn, trip.startsOn)),
            ),
          )
      : [];
    const list = participants.map(({ row, student }) => ({
      id: row.id,
      studentId: student.id,
      givenName: student.givenName,
      familyName: student.familyName,
      authorisation: answers.find((a) => a.studentId === student.id)?.answer ?? null,
      classGroupId: enrolled.find((e) => e.studentId === student.id)?.classGroupId ?? null,
    }));
    const policy = await companionCommitmentPolicyOf(tx);
    const traceOf = await commitmentTraces(
      tx,
      companions.map((c) => c.row.id),
    );
    const withCommitment = companions.map((c) => {
      const trace = traceOf(c.row.id);
      return {
        id: c.row.id,
        teacherId: c.row.teacherId,
        displayName: c.displayName,
        commitment: commitmentProgress(
          { registerAt: trace.register?.at ?? null, paperAt: trace.paper?.recordedAt ?? null },
          policy.channel,
        ),
        paperCommitment: trace.paper,
      };
    });
    return {
      ...summaryOf(trip, await this.classesOf(tx, trip.id)),
      organiserId: trip.organiserId,
      consentFormId: trip.consentFormId,
      participants: list,
      companions: withCommitment,
      studentsPerCompanion: ratio,
      committedCompanions: committedCompanions(withCommitment.map((c) => c.commitment)),
      commitment: policy,
      requiredCompanions: requiredCompanions(
        list.filter((p) => p.authorisation === 'accepted').length,
        ratio,
      ),
    };
  }

  private async standingParticipants(tx: TenantTransaction, tripId: string) {
    return tx
      .select({ studentId: tripParticipants.studentId })
      .from(tripParticipants)
      .where(and(eq(tripParticipants.tripId, tripId), isNull(tripParticipants.cancelledAt)));
  }

  private async classesOf(tx: TenantTransaction, tripId: string) {
    return (
      await tx
        .select({ id: fieldTripClasses.classGroupId })
        .from(fieldTripClasses)
        .where(eq(fieldTripClasses.tripId, tripId))
    ).map((r) => r.id);
  }

  private async trip(tx: TenantTransaction, id: string): Promise<Trip> {
    const [trip] = await tx.select().from(fieldTrips).where(eq(fieldTrips.id, id));
    if (!trip) throw notFound('field_trip_not_found', 'Uscita inesistente.');
    return trip;
  }

  /** The organiser or the administration may change the trip. */
  /**
   * Hours an accompanying teacher worked outside the timetable on a day of an approved trip:
   * the teacher records their own, the presidenza anyone's. The compensation is decided elsewhere.
   */
  recordCompanionHours(
    ctx: SchoolContext,
    companionId: string,
    input: RecordCompanionHours,
  ): Promise<CreatedResponse> {
    const id = newId('tripCompanionHours');
    return this.actions.write(ctx, async (tx) => {
      const [companion] = await tx
        .select()
        .from(tripCompanions)
        .where(eq(tripCompanions.id, companionId));
      if (!companion || companion.cancelledAt)
        throw notFound('trip_companion_not_found', 'Accompagnatore inesistente.');
      if (companion.teacherId !== ctx.userId && !hasAnyRole(ctx, PRESIDENZA_ROLES))
        throw forbidden('not_your_hours', 'Le ore le registra l’accompagnatore o la presidenza.');
      const trip = await this.trip(tx, companion.tripId);
      if (!trip.approvedAt || trip.cancelledAt)
        throw unprocessable('trip_not_approved', 'Le ore si registrano per un’uscita approvata.');
      if (input.date < trip.startsOn || input.date > trip.endsOn)
        throw badRequest('date_outside_trip', 'Il giorno non è dell’uscita.');
      await tx.insert(tripCompanionHours).values({
        id,
        schoolId: ctx.schoolId,
        companionId,
        date: input.date,
        minutes: input.minutes,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'trip.companion_hours',
          targetId: id,
          details: { tripId: trip.id, companionId, date: input.date, minutes: input.minutes },
        },
      };
    });
  }

  /** The hours of the companions of a trip, by teacher: the organiser, the presidenza, the office. */
  companionHours(ctx: SchoolContext, tripId: string): Promise<CompanionHours> {
    return this.actions.read(ctx, async (tx) => {
      const trip = await this.trip(tx, tripId);
      if (trip.organiserId !== ctx.userId && !isAdmin(ctx) && !hasAnyRole(ctx, STAFF_ADMIN_ROLES))
        throw forbidden(
          'not_your_trip',
          'Le ore le vedono chi organizza, la presidenza e la segreteria.',
        );
      const companions = await tx
        .select({ c: tripCompanions, name: users.displayName })
        .from(tripCompanions)
        .innerJoin(users, eq(users.id, tripCompanions.teacherId))
        .where(eq(tripCompanions.tripId, tripId));
      const hours = companions.length
        ? await tx
            .select()
            .from(tripCompanionHours)
            .where(
              inArray(
                tripCompanionHours.companionId,
                companions.map((c) => c.c.id),
              ),
            )
            .orderBy(asc(tripCompanionHours.date))
        : [];
      return {
        tripId,
        companions: companions.map(({ c, name }) => {
          const own = hours.filter((h) => h.companionId === c.id);
          return {
            companionId: c.id,
            teacherId: c.teacherId,
            teacherName: name,
            totalMinutes: own.filter((h) => !h.cancelledAt).reduce((n, h) => n + h.minutes, 0),
            entries: own.map((h) => ({
              id: h.id,
              date: h.date,
              minutes: h.minutes,
              note: h.note,
              cancellation: cancellationOf(h),
            })),
          };
        }),
      };
    });
  }

  private async organised(tx: TenantTransaction, ctx: SchoolContext, id: string) {
    const trip = await this.trip(tx, id);
    if (!isAdmin(ctx) && trip.organiserId !== ctx.userId)
      throw forbidden('not_your_trip', 'L’uscita la cambia chi la organizza o la segreteria.');
    if (trip.cancelledAt) throw unprocessable('trip_cancelled', 'L’uscita è annullata.');
    return trip;
  }

  /** Participants and companions change until the approval. */
  private async editable(tx: TenantTransaction, ctx: SchoolContext, id: string) {
    const trip = await this.organised(tx, ctx, id);
    if (trip.approvedAt) throw unprocessable('trip_approved', 'L’uscita è già approvata.');
    return trip;
  }

  private async requireOrganiser(tx: TenantTransaction, ctx: SchoolContext, classGroupId: string) {
    if (isAdmin(ctx)) return;
    if (
      hasAnyRole(ctx, ['teacher', 'class_coordinator']) &&
      (await teachesClass(tx, ctx.userId, classGroupId, todayInItaly()))
    )
      return;
    throw forbidden('not_your_class', 'Un’uscita la propone un docente delle classi che partono.');
  }
}

function summaryOf(trip: Trip, classGroupIds: string[]): FieldTripSummary {
  return {
    id: trip.id,
    kind: trip.kind,
    title: trip.title,
    destination: trip.destination,
    startsOn: trip.startsOn,
    endsOn: trip.endsOn,
    fromSlot: trip.fromSlot,
    toSlot: trip.toSlot,
    classGroupIds,
    approvedAt: trip.approvedAt?.toISOString() ?? null,
    cancellation: cancellationOf(trip),
  };
}
