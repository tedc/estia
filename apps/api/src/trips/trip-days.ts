import {
  consentRequests,
  consentResponses,
  enrollments,
  fieldTripClasses,
  fieldTrips,
  schools,
  type TenantTransaction,
  tripCompanions,
  tripParticipants,
} from '@registro/db';
import { classAwayOnTrip, tripSlotsOn } from '@registro/domain';
import { and, eq, gte, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';

/** Approved, standing trips that include `date`. */
function onDate(date: string) {
  return and(
    isNotNull(fieldTrips.approvedAt),
    isNull(fieldTrips.cancelledAt),
    lte(fieldTrips.startsOn, date),
    gte(fieldTrips.endsOn, date),
  );
}

/**
 * The hours some students are away on an approved trip on `date` (out of class, present): the
 * participants whose authorisation was accepted. Who was refused or never answered stays at
 * school, in the roll call and on the evacuation list.
 */
export async function tripHoursOfStudents(
  tx: TenantTransaction,
  studentIds: readonly string[],
  date: string,
  tripId?: string,
): Promise<{ studentId: string; fromSlot: number; toSlot: number }[]> {
  if (studentIds.length === 0) return [];
  const rows = await tx
    .select({ trip: fieldTrips, studentId: tripParticipants.studentId })
    .from(tripParticipants)
    .innerJoin(fieldTrips, eq(fieldTrips.id, tripParticipants.tripId))
    .innerJoin(
      consentRequests,
      and(
        eq(consentRequests.formId, fieldTrips.consentFormId),
        eq(consentRequests.studentId, tripParticipants.studentId),
      ),
    )
    .innerJoin(
      consentResponses,
      and(
        eq(consentResponses.requestId, consentRequests.id),
        isNull(consentResponses.cancelledAt),
        eq(consentResponses.answer, 'accepted'),
      ),
    )
    .where(
      and(
        inArray(tripParticipants.studentId, [...studentIds]),
        isNull(tripParticipants.cancelledAt),
        tripId ? eq(fieldTrips.id, tripId) : undefined,
        onDate(date),
      ),
    );
  return rows.flatMap((r) => {
    const slots = tripSlotsOn(r.trip, date);
    return slots ? [{ studentId: r.studentId, ...slots }] : [];
  });
}

/**
 * The classes away on an approved trip on `date`, with the hours it takes (whole day = 1–12): a
 * class counts as away once the school's share of its students are authorised participants
 * (`schools.trip_class_away_percent`, all of them by default, TRIP-3). With some students at
 * school the lesson goes on, and its teacher still signs it.
 */
export async function tripHoursOfClasses(
  tx: TenantTransaction,
  classGroupIds: readonly string[],
  date: string,
): Promise<Map<string, { fromSlot: number; toSlot: number; title: string; wholeDay: boolean }>> {
  const result = new Map<
    string,
    { fromSlot: number; toSlot: number; title: string; wholeDay: boolean }
  >();
  if (classGroupIds.length === 0) return result;
  const rows = await tx
    .select({ trip: fieldTrips, classGroupId: fieldTripClasses.classGroupId })
    .from(fieldTripClasses)
    .innerJoin(fieldTrips, eq(fieldTrips.id, fieldTripClasses.tripId))
    .where(and(inArray(fieldTripClasses.classGroupId, [...classGroupIds]), onDate(date)));
  const [school] = await tx.select({ awayPercent: schools.tripClassAwayPercent }).from(schools);
  for (const r of rows) {
    const slots = tripSlotsOn(r.trip, date);
    if (!slots) continue;
    const enrolled = (
      await tx
        .select({ studentId: enrollments.studentId })
        .from(enrollments)
        .where(
          and(
            eq(enrollments.classGroupId, r.classGroupId),
            lte(enrollments.startsOn, date),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
          ),
        )
    ).map((e) => e.studentId);
    const away = new Set(
      (await tripHoursOfStudents(tx, enrolled, date, r.trip.id)).map((a) => a.studentId),
    );
    if (classAwayOnTrip(new Set(enrolled).size, away.size, school?.awayPercent ?? 100))
      result.set(r.classGroupId, {
        ...slots,
        title: r.trip.title,
        wholeDay: r.trip.fromSlot === null,
      });
  }
  return result;
}

/**
 * The accompanying teachers of the approved trips on `date`, as absences of those hours: away from
 * their other classes, which the cover dashboard shows as uncovered (TRIP-3).
 */
export async function tripCompanionAbsences(
  tx: TenantTransaction,
  date: string,
): Promise<
  { userId: string; startsOn: string; endsOn: string; fromSlot: number; toSlot: number }[]
> {
  const rows = await tx
    .select({ trip: fieldTrips, teacherId: tripCompanions.teacherId })
    .from(tripCompanions)
    .innerJoin(fieldTrips, eq(fieldTrips.id, tripCompanions.tripId))
    .where(and(isNull(tripCompanions.cancelledAt), onDate(date)));
  return rows.flatMap((r) => {
    const slots = tripSlotsOn(r.trip, date);
    return slots ? [{ userId: r.teacherId, startsOn: date, endsOn: date, ...slots }] : [];
  });
}
