import {
  classGroups,
  enrollments,
  fieldTripClasses,
  fieldTrips,
  grades,
  homeworkAssignments,
  lessonSignatures,
  lessons,
  lessonTags,
  schools,
  schoolYears,
  staffAppointments,
  staffAssignments,
  staffContracts,
  studentPlans,
  subjects,
  type TenantTransaction,
  teachings,
  textbookAdoptions,
  timetableEntries,
  tripCompanions,
  tripParticipants,
  users,
} from '@registro/db';
import {
  absenceRate,
  classLabel,
  dateValue,
  gradeDistributionValue,
  homeworkList,
  hoursOf,
  italianDate,
  LESSON_TAGS,
  listValue,
  numberValue,
  type SourceValue,
  servicePeriods,
  tableValue,
  taggedLessons,
  taggedLessonsSource,
  textValue,
  topicsByMonth,
  weeklyHoursText,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, ne, or } from 'drizzle-orm';
import { EMPLOYMENT_LABELS, QUALIFICATION_LABELS } from '../staff-records/certificate-pdf';
import { yearValidity } from '../students/validity';

/** The plans of special needs (BES) whose number `class.plans_count` gives. */
const SPECIAL_NEEDS_PLANS = ['pei', 'pdp'] as const;

type Teaching = typeof teachings.$inferSelect;
type ClassRow = typeof classGroups.$inferSelect;
type YearRow = typeof schoolYears.$inferSelect;
type TripRow = typeof fieldTrips.$inferSelect;

/** The objects a document reaches, already found and allowed by the caller. */
export interface SourceTarget {
  year: YearRow | null;
  /** The day the data is taken on: today, or the last day of a past year. */
  on: string;
  teaching?: Teaching;
  cls?: ClassRow;
  userId?: string;
  trip?: TripRow;
}

type Reader = (tx: TenantTransaction, target: SourceTarget) => Promise<SourceValue | null>;

const enrolledOn = (tx: TenantTransaction, classGroupId: string, on: string) =>
  tx
    .select({ id: enrollments.studentId })
    .from(enrollments)
    .where(
      and(
        eq(enrollments.classGroupId, classGroupId),
        lte(enrollments.startsOn, on),
        or(isNull(enrollments.endsOn), gte(enrollments.endsOn, on)),
      ),
    );

/** The lessons of a teaching post its teacher signed, not cancelled. */
const signedLessons = (tx: TenantTransaction, post: Teaching) =>
  tx
    .select({
      id: lessons.id,
      date: lessons.date,
      topic: lessons.topic,
      durationMinutes: lessons.durationMinutes,
    })
    .from(lessons)
    .innerJoin(lessonSignatures, eq(lessonSignatures.lessonId, lessons.id))
    .where(
      and(
        eq(lessons.classGroupId, post.classGroupId),
        eq(lessons.subjectId, post.subjectId),
        eq(lessonSignatures.teacherId, post.teacherId),
        isNull(lessons.cancelledAt),
        isNull(lessonSignatures.cancelledAt),
      ),
    );

async function books(
  tx: TenantTransaction,
  cls: ClassRow,
  subjectId: string | null,
): Promise<SourceValue | null> {
  if (cls.level === null) return tableValue([]);
  const rows = await tx
    .select({
      subject: subjects.name,
      title: textbookAdoptions.title,
      authors: textbookAdoptions.authors,
      publisher: textbookAdoptions.publisher,
      isbn: textbookAdoptions.isbn,
    })
    .from(textbookAdoptions)
    .innerJoin(subjects, eq(subjects.id, textbookAdoptions.subjectId))
    .where(
      and(
        eq(textbookAdoptions.schoolYearId, cls.schoolYearId),
        eq(textbookAdoptions.level, cls.level),
        eq(textbookAdoptions.section, cls.section),
        subjectId ? eq(textbookAdoptions.subjectId, subjectId) : undefined,
        ne(textbookAdoptions.status, 'rejected'),
        isNull(textbookAdoptions.cancelledAt),
      ),
    )
    .orderBy(asc(subjects.name), asc(textbookAdoptions.title));
  return tableValue(rows);
}

async function currentService(tx: TenantTransaction, userId: string, on: string) {
  const rows = await tx.select().from(staffContracts).where(eq(staffContracts.userId, userId));
  const periods = servicePeriods(
    rows.map((r) => ({
      validFrom: r.validFrom,
      serviceEndOn: r.serviceEndOn,
      qualification: r.qualification,
      employmentKind: r.employmentKind,
      competitionClass: r.competitionClass,
      weeklyMinutes: r.weeklyMinutes,
      partTimePercent: r.partTimePercent,
      cancelled: r.cancelledAt !== null,
      recordedAt: r.createdAt.toISOString(),
    })),
    on,
  );
  return { first: periods[0] ?? null, current: periods.at(-1) ?? null };
}

const classOf = (t: SourceTarget) => t.cls;
const postOf = (t: SourceTarget) => t.teaching;

/**
 * How each source of the catalog is read. A source not here, or an object the document does not
 * reach, gives no value: the field stays empty. `class.projects` waits for the projects (DOC-12).
 */
const READERS: Record<string, Reader> = {
  'school.name': async (tx) => {
    const [row] = await tx.select({ name: schools.name }).from(schools);
    return textValue(row?.name);
  },
  'school.year': async (_tx, t) => textValue(t.year?.label),
  'school.date': async (_tx, t) => dateValue(t.on),

  'class.name': async (_tx, t) => (t.cls ? textValue(classLabel(t.cls)) : null),
  'class.coordinator': async (tx, t) => {
    const cls = classOf(t);
    if (!cls?.coordinatorId) return null;
    const [row] = await tx
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, cls.coordinatorId));
    return textValue(row?.name);
  },
  'class.council': async (tx, t) => {
    const cls = classOf(t);
    if (!cls) return null;
    const rows = await tx
      .select({ subject: subjects.name, teacher: users.displayName })
      .from(teachings)
      .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
      .innerJoin(users, eq(users.id, teachings.teacherId))
      .where(
        and(
          eq(teachings.classGroupId, cls.id),
          or(isNull(teachings.startsOn), lte(teachings.startsOn, t.on)),
          or(isNull(teachings.endsOn), gte(teachings.endsOn, t.on)),
        ),
      )
      .orderBy(asc(subjects.name), asc(users.displayName));
    return tableValue(rows);
  },
  'class.students_count': async (tx, t) => {
    const cls = classOf(t);
    return cls ? numberValue((await enrolledOn(tx, cls.id, t.on)).length) : null;
  },
  'class.plans_count': async (tx, t) => {
    const cls = classOf(t);
    if (!cls) return null;
    const ids = (await enrolledOn(tx, cls.id, t.on)).map((s) => s.id);
    if (ids.length === 0) return numberValue(0);
    // Only how many: never who, nor what the plan says. Only the special needs (PEI, PDP): a PFI
    // (every student of a vocational course) or a PFP (a student-athlete) is not one.
    const rows = await tx
      .selectDistinct({ studentId: studentPlans.studentId })
      .from(studentPlans)
      .where(
        and(
          inArray(studentPlans.studentId, ids),
          eq(studentPlans.schoolYearId, cls.schoolYearId),
          inArray(studentPlans.kind, SPECIAL_NEEDS_PLANS),
        ),
      );
    return numberValue(rows.length);
  },
  'class.absence_rate': async (tx, t) => {
    const cls = classOf(t);
    if (!cls) return null;
    const ids = (await enrolledOn(tx, cls.id, t.on)).map((s) => s.id);
    const validity = await yearValidity(tx, cls.id, ids);
    return numberValue(
      absenceRate(
        [...validity.values()].map((v) => ({
          absentMinutes: v.countedAbsentMinutes,
          annualMinutes: v.annualMinutes ?? null,
        })),
      ),
    );
  },
  'class.textbooks': async (tx, t) => (t.cls ? books(tx, t.cls, null) : null),
  'class.trips': async (tx, t) => {
    const cls = classOf(t);
    if (!cls) return null;
    const rows = await tx
      .select({
        startsOn: fieldTrips.startsOn,
        title: fieldTrips.title,
        destination: fieldTrips.destination,
      })
      .from(fieldTripClasses)
      .innerJoin(fieldTrips, eq(fieldTrips.id, fieldTripClasses.tripId))
      .where(and(eq(fieldTripClasses.classGroupId, cls.id), isNull(fieldTrips.cancelledAt)))
      .orderBy(asc(fieldTrips.startsOn));
    return tableValue(
      rows.map((r) => ({
        date: italianDate(r.startsOn),
        title: r.title,
        destination: r.destination,
      })),
    );
  },

  'teaching.subject': async (tx, t) => {
    const post = postOf(t);
    if (!post) return null;
    const [row] = await tx
      .select({ name: subjects.name })
      .from(subjects)
      .where(eq(subjects.id, post.subjectId));
    return textValue(row?.name);
  },
  'teaching.teacher': async (tx, t) => {
    const post = postOf(t);
    if (!post) return null;
    const [row] = await tx
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, post.teacherId));
    return textValue(row?.name);
  },
  'teaching.weekly_hours': async (tx, t) => {
    const post = postOf(t);
    if (!post) return null;
    const rows = await tx
      .select({ minutes: timetableEntries.durationMinutes })
      .from(timetableEntries)
      .where(
        and(
          eq(timetableEntries.teachingId, post.id),
          lte(timetableEntries.validFrom, t.on),
          or(isNull(timetableEntries.validTo), gte(timetableEntries.validTo, t.on)),
        ),
      );
    // No timetable yet: unknown, not zero.
    return rows.length ? numberValue(hoursOf(rows.reduce((s, r) => s + r.minutes, 0))) : null;
  },
  'teaching.hours_done': async (tx, t) => {
    const post = postOf(t);
    if (!post) return null;
    const rows = await signedLessons(tx, post);
    return numberValue(hoursOf(rows.reduce((s, r) => s + r.durationMinutes, 0)));
  },
  'teaching.topics': async (tx, t) => {
    const post = postOf(t);
    return post ? topicsByMonth(await signedLessons(tx, post)) : null;
  },
  'teaching.homework': async (tx, t) => {
    const post = postOf(t);
    if (!post) return null;
    const rows = await tx
      .select({ dueOn: homeworkAssignments.dueOn, text: homeworkAssignments.text })
      .from(homeworkAssignments)
      .innerJoin(lessons, eq(lessons.id, homeworkAssignments.lessonId))
      .where(
        and(
          eq(lessons.classGroupId, post.classGroupId),
          eq(lessons.subjectId, post.subjectId),
          isNull(lessons.cancelledAt),
          isNull(homeworkAssignments.cancelledAt),
        ),
      );
    return homeworkList(rows);
  },
  ...Object.fromEntries(
    LESSON_TAGS.map((tag): [string, Reader] => [
      taggedLessonsSource(tag),
      async (tx, t) => {
        const post = postOf(t);
        if (!post) return null;
        const signed = await signedLessons(tx, post);
        if (signed.length === 0) return taggedLessons([]);
        const tagged = new Set(
          (
            await tx
              .select({ lessonId: lessonTags.lessonId })
              .from(lessonTags)
              .where(
                and(
                  eq(lessonTags.tag, tag),
                  inArray(
                    lessonTags.lessonId,
                    signed.map((l) => l.id),
                  ),
                ),
              )
          ).map((r) => r.lessonId),
        );
        return taggedLessons(signed.filter((l) => tagged.has(l.id)));
      },
    ]),
  ),
  'teaching.grade_distribution': async (tx, t) => {
    const post = postOf(t);
    if (!post) return null;
    const ids = (
      await tx
        .selectDistinct({ id: enrollments.studentId })
        .from(enrollments)
        .where(eq(enrollments.classGroupId, post.classGroupId))
    ).map((s) => s.id);
    if (ids.length === 0) return gradeDistributionValue([]);
    const rows = await tx
      .select({ value: grades.value })
      .from(grades)
      .where(
        and(
          inArray(grades.studentId, ids),
          eq(grades.subjectId, post.subjectId),
          eq(grades.teacherId, post.teacherId),
          isNull(grades.cancelledAt),
          t.year ? gte(grades.date, t.year.startsOn) : undefined,
          t.year ? lte(grades.date, t.year.endsOn) : undefined,
        ),
      );
    return gradeDistributionValue(rows.map((r) => Number(r.value)));
  },
  'teaching.textbooks': async (tx, t) =>
    t.cls && t.teaching ? books(tx, t.cls, t.teaching.subjectId) : null,

  'person.name': async (tx, t) => {
    if (!t.userId) return null;
    const [row] = await tx
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, t.userId));
    return textValue(row?.name);
  },
  'person.qualification': async (tx, t) => {
    if (!t.userId) return null;
    const q = (await currentService(tx, t.userId, t.on)).current?.qualification;
    return q ? textValue(QUALIFICATION_LABELS[q] ?? q) : null;
  },
  'person.employment': async (tx, t) => {
    if (!t.userId) return null;
    const e = (await currentService(tx, t.userId, t.on)).current?.employmentKind;
    return e ? textValue(EMPLOYMENT_LABELS[e] ?? e) : null;
  },
  'person.competition_class': async (tx, t) =>
    t.userId
      ? textValue((await currentService(tx, t.userId, t.on)).current?.competitionClass)
      : null,
  'person.service_start': async (tx, t) =>
    t.userId ? dateValue((await currentService(tx, t.userId, t.on)).first?.from) : null,
  'person.weekly_hours': async (tx, t) =>
    t.userId
      ? textValue(
          weeklyHoursText(
            (await currentService(tx, t.userId, t.on)).current?.weeklyMinutes ?? null,
          ),
        )
      : null,
  'person.assignments': async (tx, t) => {
    if (!t.userId || !t.year) return null;
    const rows = await tx
      .select({
        title: staffAssignments.title,
        from: staffAssignments.startsOn,
        to: staffAssignments.endsOn,
      })
      .from(staffAssignments)
      .where(
        and(
          eq(staffAssignments.userId, t.userId),
          eq(staffAssignments.schoolYearId, t.year.id),
          isNull(staffAssignments.cancelledAt),
        ),
      )
      .orderBy(asc(staffAssignments.startsOn), asc(staffAssignments.title));
    return tableValue(
      rows.map((r) => ({
        title: r.title,
        from: italianDate(r.from),
        to: r.to ? italianDate(r.to) : null,
      })),
    );
  },
  'person.appointment_hours': async (tx, t) => {
    if (!t.userId || !t.year) return null;
    const rows = await tx
      .select({ hours: staffAppointments.hours })
      .from(staffAppointments)
      .where(
        and(
          eq(staffAppointments.userId, t.userId),
          eq(staffAppointments.schoolYearId, t.year.id),
          eq(staffAppointments.status, 'accepted'),
          isNull(staffAppointments.cancelledAt),
        ),
      );
    return numberValue(rows.reduce((s, r) => s + (r.hours ?? 0), 0));
  },

  'trip.title': async (_tx, t) => textValue(t.trip?.title),
  'trip.destination': async (_tx, t) => textValue(t.trip?.destination),
  'trip.starts_on': async (_tx, t) => dateValue(t.trip?.startsOn),
  'trip.ends_on': async (_tx, t) => dateValue(t.trip?.endsOn),
  'trip.classes': async (tx, t) => {
    if (!t.trip) return null;
    const rows = await tx
      .select({ level: classGroups.level, section: classGroups.section })
      .from(fieldTripClasses)
      .innerJoin(classGroups, eq(classGroups.id, fieldTripClasses.classGroupId))
      .where(eq(fieldTripClasses.tripId, t.trip.id))
      .orderBy(asc(classGroups.level), asc(classGroups.section));
    return listValue(rows.map(classLabel));
  },
  'trip.participants_count': async (tx, t) => {
    if (!t.trip) return null;
    const rows = await tx
      .select({ id: tripParticipants.id })
      .from(tripParticipants)
      .where(and(eq(tripParticipants.tripId, t.trip.id), isNull(tripParticipants.cancelledAt)));
    return numberValue(rows.length);
  },
  'trip.companions': async (tx, t) => {
    if (!t.trip) return null;
    const rows = await tx
      .select({ name: users.displayName })
      .from(tripCompanions)
      .innerJoin(users, eq(users.id, tripCompanions.teacherId))
      .where(and(eq(tripCompanions.tripId, t.trip.id), isNull(tripCompanions.cancelledAt)))
      .orderBy(asc(users.displayName));
    return listValue(rows.map((r) => r.name));
  },
};

/** The codes the API knows how to read (a test checks they are the catalog's). */
export const READABLE_SOURCES: readonly string[] = Object.keys(READERS);

/**
 * Reads the sources asked, inside the tenant transaction of the caller, who has already checked
 * that the person filling the document may see the objects of `target`. The domain gets the data.
 */
export async function readSources(
  tx: TenantTransaction,
  target: SourceTarget,
  codes: readonly string[],
): Promise<Record<string, SourceValue | null>> {
  const values: Record<string, SourceValue | null> = {};
  for (const code of codes) {
    const read = READERS[code];
    values[code] = read ? await read(tx, target) : null;
  }
  return values;
}
