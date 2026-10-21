import {
  consentRequests,
  consentResponses,
  fieldTripClasses,
  fieldTrips,
  type TenantTransaction,
  tripParticipants,
} from '@registro/db';
import { tripSlotsOn } from '@registro/domain';
import { and, eq, gte, inArray, isNotNull, isNull, lte } from 'drizzle-orm';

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
        onDate(date),
      ),
    );
  return rows.flatMap((r) => {
    const slots = tripSlotsOn(r.trip, date);
    return slots ? [{ studentId: r.studentId, ...slots }] : [];
  });
}

/** The classes on an approved trip on `date`, with the hours it takes (whole day = 1–12). */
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
  for (const r of rows) {
    const slots = tripSlotsOn(r.trip, date);
    if (slots)
      result.set(r.classGroupId, {
        ...slots,
        title: r.trip.title,
        wholeDay: r.trip.fromSlot === null,
      });
  }
  return result;
}
