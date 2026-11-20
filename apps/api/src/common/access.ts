import {
  classGroups,
  enrollments,
  guardianships,
  schools,
  schoolYears,
  students,
  substitutions,
  type TenantTransaction,
  teachings,
} from '@registro/db';
import { type Capability, can, type Role, rolesWith } from '@registro/domain';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { SchoolContext } from '../school-context/school-context';
import { forbidden } from './api-errors';
import { guardedStudents, guardianMayAct } from './guardians';

/** Who runs the school's records: structure, people, every class (`register.admin`). */
export const ADMIN_ROLES: readonly Role[] = rolesWith('register.admin');
/** Who reads the school's records: the administration and the teachers (`register.read`). */
export const STAFF_ROLES: readonly Role[] = rolesWith('register.read');
/** Who handles personnel matters: staff absences, availability, hour bank (`staff.admin`). */
export const STAFF_ADMIN_ROLES: readonly Role[] = rolesWith('staff.admin');

/** Whether the roles this session acts in hold a capability (`packages/domain` permissions). */
export function hasCapability(context: SchoolContext, capability: Capability): boolean {
  return can(context.effectiveRoles, capability);
}

export function hasAnyRole(context: SchoolContext, roles: readonly Role[]): boolean {
  return context.effectiveRoles.some((role) => roles.includes(role));
}

export function requireAnyRole(context: SchoolContext, roles: readonly Role[]): void {
  if (!hasAnyRole(context, roles)) {
    throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
  }
}

export const isAdmin = (context: SchoolContext) => hasAnyRole(context, ADMIN_ROLES);

/**
 * The presidenza: principal, vice-principal and collaborators of the principal. They authorise
 * substitutions (supplenze), late entries and early exits, standing permissions.
 */
export const PRESIDENZA_ROLES: readonly Role[] = rolesWith('presidenza');

/** The teaching posts of a teacher in a class valid on `date`: they decide the signing role. */
export async function postsInClass(
  tx: TenantTransaction,
  teacherId: string,
  classGroupId: string,
  date: string,
) {
  return tx
    .select({ id: teachings.id, kind: teachings.kind, subjectId: teachings.subjectId })
    .from(teachings)
    .where(
      and(
        eq(teachings.teacherId, teacherId),
        eq(teachings.classGroupId, classGroupId),
        or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
        or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
      ),
    )
    .orderBy(teachings.createdAt);
}

/** A standing substitution of this teacher in this class on `date` (in `slot`, if given). */
export async function standingSubstitution(
  tx: TenantTransaction,
  substituteId: string,
  classGroupId: string,
  date: string,
  slot?: number,
) {
  const [row] = await tx
    .select({ substitution: substitutions, subjectId: teachings.subjectId })
    .from(substitutions)
    .innerJoin(teachings, eq(teachings.id, substitutions.teachingId))
    .where(
      and(
        eq(substitutions.substituteId, substituteId),
        eq(substitutions.classGroupId, classGroupId),
        eq(substitutions.date, date),
        slot === undefined ? undefined : eq(substitutions.slot, slot),
        isNull(substitutions.cancelledAt),
      ),
    )
    .limit(1);
  return row ? { ...row.substitution, subjectId: row.subjectId } : null;
}

/** A teaching post of this teacher in this class valid on `date` (optionally for one subject). */
export async function teachesClass(
  tx: TenantTransaction,
  teacherId: string,
  classGroupId: string,
  date: string,
  subjectId?: string,
): Promise<boolean> {
  const rows = await tx
    .select({ id: teachings.id })
    .from(teachings)
    .where(
      and(
        eq(teachings.teacherId, teacherId),
        eq(teachings.classGroupId, classGroupId),
        subjectId ? eq(teachings.subjectId, subjectId) : undefined,
        or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
        or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** The teaching posts of a teacher valid on `date`, within their school year. */
export async function teachingsOn(tx: TenantTransaction, teacherId: string, date: string) {
  return tx
    .select({
      id: teachings.id,
      classGroupId: teachings.classGroupId,
      studyGroupId: teachings.studyGroupId,
      subjectId: teachings.subjectId,
      kind: teachings.kind,
    })
    .from(teachings)
    .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
    .where(
      and(
        eq(teachings.teacherId, teacherId),
        lte(schoolYears.startsOn, date),
        gte(schoolYears.endsOn, date),
        or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
        or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
      ),
    );
}

/**
 * The classes whose register this person keeps on `date` (SEC-9): the classes of their valid
 * teaching posts and of their substitutions that day. Empty for anyone but a teacher.
 */
export async function classesKeptOn(
  tx: TenantTransaction,
  context: SchoolContext,
  date: string,
): Promise<Set<string>> {
  if (!hasAnyRole(context, ['teacher', 'class_coordinator'])) return new Set();
  const posts = await teachingsOn(tx, context.userId, date);
  const covered = await tx
    .select({ classGroupId: substitutions.classGroupId })
    .from(substitutions)
    .where(
      and(
        eq(substitutions.substituteId, context.userId),
        eq(substitutions.date, date),
        isNull(substitutions.cancelledAt),
      ),
    );
  return new Set([...posts, ...covered].map((r) => r.classGroupId));
}

/** A span of days, both ends included. */
export interface DaySpan {
  from: string;
  to: string;
}

/**
 * The days within [from, to] on which this person keeps the register of the class (SEC-9): all of
 * them for who runs the records (`'all'`); for a teacher the days of their teaching posts there
 * (within the school year of the post) and the days of their substitutions there. A substitution,
 * even a future one, opens its own day only, never the history of the class.
 */
export async function registerDaysIn(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
  from: string,
  to: string,
): Promise<'all' | DaySpan[]> {
  if (isAdmin(context)) return 'all';
  if (!hasAnyRole(context, ['teacher', 'class_coordinator'])) return [];
  const posts = await tx
    .select({
      startsOn: teachings.startsOn,
      endsOn: teachings.endsOn,
      yearStartsOn: schoolYears.startsOn,
      yearEndsOn: schoolYears.endsOn,
    })
    .from(teachings)
    .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
    .where(and(eq(teachings.teacherId, context.userId), eq(teachings.classGroupId, classGroupId)));
  const spans: DaySpan[] = [];
  for (const post of posts) {
    const start = [from, post.yearStartsOn, post.startsOn ?? post.yearStartsOn].sort().at(-1);
    const end = [to, post.yearEndsOn, post.endsOn ?? post.yearEndsOn].sort()[0];
    if (start && end && start <= end) spans.push({ from: start, to: end });
  }
  const covered = await tx
    .select({ date: substitutions.date })
    .from(substitutions)
    .where(
      and(
        eq(substitutions.substituteId, context.userId),
        eq(substitutions.classGroupId, classGroupId),
        gte(substitutions.date, from),
        lte(substitutions.date, to),
        isNull(substitutions.cancelledAt),
      ),
    );
  for (const { date } of covered) spans.push({ from: date, to: date });
  return spans;
}

/** Whether `date` falls in one of the spans of `registerDaysIn`. */
export function inSpans(spans: 'all' | readonly DaySpan[], date: string): boolean {
  return spans === 'all' || spans.some((s) => s.from <= date && date <= s.to);
}

/** The class a student is enrolled in on `date`, or null. */
export async function classOfStudent(
  tx: TenantTransaction,
  studentId: string,
  date: string,
): Promise<string | null> {
  const rows = await tx
    .select({ classGroupId: enrollments.classGroupId })
    .from(enrollments)
    .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
    .where(
      and(
        eq(enrollments.studentId, studentId),
        lte(enrollments.startsOn, date),
        or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
      ),
    )
    .limit(1);
  return rows[0]?.classGroupId ?? null;
}

/**
 * The coordinator of a class: the teacher designated for it (`class_groups.coordinator_id`), who
 * must still teach there; for a class without a designated coordinator, any `class_coordinator`
 * teaching in it (the rule before 21/10/2026).
 */
export async function isClassCoordinator(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
  date: string,
): Promise<boolean> {
  if (!hasAnyRole(context, ['teacher', 'class_coordinator'])) return false;
  const [row] = await tx
    .select({ coordinatorId: classGroups.coordinatorId })
    .from(classGroups)
    .where(eq(classGroups.id, classGroupId));
  if (!row) return false;
  if (row.coordinatorId !== null && row.coordinatorId !== context.userId) return false;
  if (row.coordinatorId === null && !hasAnyRole(context, ['class_coordinator'])) return false;
  return teachesClass(tx, context.userId, classGroupId, date);
}

/**
 * The presidenza, who acts on the register of every class (`register.override`, SEC-7): running
 * the records (`register.admin`, the secretariat too) reads every class but writes in none.
 */
export const mayOverrideRegister = (context: SchoolContext) =>
  hasCapability(context, 'register.override');

/**
 * May annul a register act recorded by someone else (a grade, a note, an absence, an assessment,
 * a lesson): the presidenza, or an office the school allows (`register_override_roles`, SEC-7,
 * none by default). Who recorded the act annuls it anyway.
 */
export async function mayAnnulOthersActs(
  tx: TenantTransaction,
  context: SchoolContext,
): Promise<boolean> {
  if (mayOverrideRegister(context)) return true;
  if (!isAdmin(context)) return false;
  const [row] = await tx.select({ roles: schools.registerOverrideRoles }).from(schools);
  const allowed: readonly Role[] = row?.roles ?? [];
  return context.effectiveRoles.some((role) => allowed.includes(role));
}

/** Who chairs the class council here: the presidenza, or the coordinator of the class. */
export async function requireCouncilChair(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
): Promise<void> {
  if (mayOverrideRegister(context)) return;
  if (await isClassCoordinator(tx, context, classGroupId, todayInItaly())) return;
  throw forbidden(
    'council_chair_required',
    'Lo fa chi presiede il consiglio di classe: il coordinatore della classe o la presidenza.',
  );
}

/**
 * May record in the register what the council signed on paper (HYB-7: the signed tabellone, the
 * signed minutes) and annul that record: the council chair, or the office that transcribes it
 * (SEC-7). The record names the day of the paper signature; the act stays the council's.
 */
export async function requireCouncilPaperRecorder(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
): Promise<void> {
  if (isAdmin(context)) return;
  await requireCouncilChair(tx, context, classGroupId);
}

/**
 * May write the teachers' acts in the register of a class (grades, notes, assessments, lessons):
 * the presidenza, a teacher with a valid teaching post there, or the substitute of the day for
 * what is not of a subject. Running the records is not enough (SEC-7): the secretariat transcribes
 * acts signed on paper with `paperRecordColumns()`, naming who signed them.
 */
export async function requireClassRegisterWrite(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
  date: string,
  subjectId?: string,
): Promise<void> {
  if (mayOverrideRegister(context)) return;
  if (await teachesOrSubstitutes(tx, context, classGroupId, date, subjectId)) return;
  throw forbidden(
    'not_your_class',
    'Scrive nel registro di questa classe chi ha una cattedra o la supplenza del giorno, o la presidenza.',
  );
}

async function teachesOrSubstitutes(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
  date: string,
  subjectId?: string,
): Promise<boolean> {
  if (!hasAnyRole(context, ['teacher', 'class_coordinator'])) return false;
  if (await teachesClass(tx, context.userId, classGroupId, date, subjectId)) return true;
  // A substitute keeps the class register (roll call, notes) on the day of the substitution;
  // what belongs to a subject (grades, assessments) stays with its teachers.
  return (
    subjectId === undefined &&
    (await standingSubstitution(tx, context.userId, classGroupId, date)) !== null
  );
}

/**
 * May read the register of a class, and keep what the office keeps there (roll call, late entries
 * and early exits at the desk, justifications brought on paper): who runs the records, the
 * teachers with a valid teaching post there, the substitute of the day for what is not of a
 * subject. The teachers' own acts are written through `requireClassRegisterWrite`.
 */
export async function requireClassRegisterAccess(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
  date: string,
  subjectId?: string,
): Promise<void> {
  if (isAdmin(context)) return;
  if (await teachesOrSubstitutes(tx, context, classGroupId, date, subjectId)) return;
  throw forbidden('not_your_class', 'Non hai una cattedra in questa classe per questa operazione.');
}

/**
 * May read what belongs to the class council (board, minutes, statistics of the class): admins and
 * the teachers with a teaching post in the class on `date`. Never a substitute of the day, who
 * keeps the class register but does not sit on the council.
 */
export async function requireClassTeacherAccess(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
  date: string,
): Promise<void> {
  if (isAdmin(context)) return;
  if (
    hasAnyRole(context, ['teacher', 'class_coordinator']) &&
    (await teachesClass(tx, context.userId, classGroupId, date))
  )
    return;
  throw forbidden('not_your_class', 'Non insegni in questa classe.');
}

/** The enrollment condition "in this class on `date`". */
function enrolledIn(classGroupId: string, date: string) {
  return and(
    eq(enrollments.classGroupId, classGroupId),
    lte(enrollments.startsOn, date),
    or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
  );
}

/**
 * May read what a class shares with families (agenda, timetable): staff who may act on the class
 * register, a guardian of a student enrolled in it, or a student enrolled in it, on `date`.
 */
export async function requireClassReadAccess(
  tx: TenantTransaction,
  context: SchoolContext,
  classGroupId: string,
  date: string,
): Promise<void> {
  if (isAdmin(context)) return;
  if (
    hasAnyRole(context, ['teacher', 'class_coordinator']) &&
    (await teachesClass(tx, context.userId, classGroupId, date))
  )
    return;
  if (hasAnyRole(context, ['guardian'])) {
    const rows = await tx
      .select({ studentId: guardianships.studentId })
      .from(guardianships)
      .innerJoin(enrollments, eq(enrollments.studentId, guardianships.studentId))
      .where(and(eq(guardianships.userId, context.userId), enrolledIn(classGroupId, date)));
    const allowed = await guardedStudents(
      tx,
      context.userId,
      rows.map((r) => r.studentId),
      'record',
      date,
    );
    if (rows.length > 0 && allowed.size > 0) return;
  }
  if (hasAnyRole(context, ['student'])) {
    const rows = await tx
      .select({ id: students.id })
      .from(students)
      .innerJoin(enrollments, eq(enrollments.studentId, students.id))
      .where(and(eq(students.userId, context.userId), enrolledIn(classGroupId, date)))
      .limit(1);
    if (rows.length > 0) return;
  }
  throw forbidden('not_your_class', 'Non segui questa classe.');
}

export type StudentRelation = 'admin' | 'teacher' | 'guardian' | 'self';

/** How the person relates to a student, or a 403: decides what they may see. */
export async function relationToStudent(
  tx: TenantTransaction,
  context: SchoolContext,
  studentId: string,
  today: string,
): Promise<StudentRelation> {
  if (isAdmin(context)) return 'admin';
  if (hasAnyRole(context, ['teacher', 'class_coordinator'])) {
    const classGroupId = await classOfStudent(tx, studentId, today);
    if (classGroupId && (await teachesClass(tx, context.userId, classGroupId, today)))
      return 'teacher';
  }
  // A guardian excluded by a court, or of a student of age when the school says so, is not one.
  if (
    hasAnyRole(context, ['guardian']) &&
    (await guardianMayAct(tx, context.userId, studentId, 'record', today))
  )
    return 'guardian';
  if (hasAnyRole(context, ['student'])) {
    const rows = await tx
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, studentId), eq(students.userId, context.userId)))
      .limit(1);
    if (rows.length > 0) return 'self';
  }
  throw forbidden('not_your_student', 'Non puoi vedere questo studente.');
}

const specialDenied = () =>
  forbidden(
    'special_data_denied',
    'Questi dati li vedono la presidenza, la segreteria didattica e i docenti della classe.',
  );

/**
 * How the person relates to a student for special-category data (plans, health, discipline,
 * religion): like `relationToStudent`, but running the register is not enough to be `admin`
 * here, it takes `students.special`. Without it, an administrator who teaches the class reads as
 * its teacher, anyone else gets a 403.
 */
export async function specialRelation(
  tx: TenantTransaction,
  context: SchoolContext,
  studentId: string,
  today: string,
): Promise<StudentRelation> {
  const relation = await relationToStudent(tx, context, studentId, today);
  if (relation !== 'admin' || hasCapability(context, 'students.special')) return relation;
  if (hasAnyRole(context, ['teacher', 'class_coordinator'])) {
    const classGroupId = await classOfStudent(tx, studentId, today);
    if (classGroupId && (await teachesClass(tx, context.userId, classGroupId, today)))
      return 'teacher';
  }
  throw specialDenied();
}

/**
 * Who keeps special-category data for the school (records them, annuls them). Without any
 * administrative role the refusal stays `role_required`, as before `students.special` existed.
 */
export function requireSpecialData(context: SchoolContext): void {
  if (hasCapability(context, 'students.special')) return;
  if (!isAdmin(context))
    throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
  throw specialDenied();
}

/** Today in the school's time zone (Italy): school dates are calendar dates, not instants. */
export function todayInItaly(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(now);
}

/** The clock time now in Italy, `HH:MM`. */
export function clockInItaly(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
}
