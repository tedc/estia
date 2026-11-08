import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateStaffAssignment,
  Organigram,
  StaffAssignment,
} from '@registro/contracts';
import {
  bodyMembers,
  campuses,
  classGroups,
  collegialBodies,
  memberships,
  schoolYears,
  staffAssignments,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  type AssignmentProblem,
  type LeadershipRole,
  newId,
  rolesWith,
  STAFF_ASSIGNMENT_KINDS,
  staffAssignmentProblem,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { PRESIDENZA_ROLES, requireAnyRole, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

/** Everyone who works at the school: the organigram is theirs, families and students excluded. */
const STAFF_MEMBER_ROLES = rolesWith('staff.member');
const LEADERSHIP: readonly LeadershipRole[] = ['principal', 'vice_principal', 'dsga'];
const GROUP_KINDS = ['department', 'committee'] as const;

const PROBLEMS: Record<AssignmentProblem, string> = {
  campus_required: 'Per il responsabile di plesso indica il plesso.',
  class_required: 'Per il tutor PCTO indica la classe.',
  class_not_allowed: 'La classe si indica solo per i tutor PCTO e di stage.',
  dates_out_of_order: 'La fine dell’incarico viene prima dell’inizio.',
  outside_school_year: 'Le date dell’incarico devono cadere nell’anno scolastico.',
};

const className = (c: { level: number; section: string }) => `${c.level}ª ${c.section}`;

/**
 * The organigram of a school year: standing assignments recorded by the presidenza, read with
 * the leadership (roles), the coordinators (designated on the class) and the departments and
 * committees (collegial bodies) with their members.
 */
@Injectable()
export class OrganizationService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateStaffAssignment): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const id = newId('staffAssignment');
    return this.actions.write(ctx, async (tx) => {
      const year = await this.year(tx, input.schoolYearId);
      const problem = staffAssignmentProblem({
        kind: input.kind,
        classGroupId: input.classGroupId ?? null,
        campusId: input.campusId ?? null,
        startsOn: input.startsOn,
        endsOn: input.endsOn ?? null,
        year,
      });
      if (problem) throw badRequest(problem, PROBLEMS[problem]);
      if (!(await isStaffMember(tx, input.userId, input.startsOn)))
        throw badRequest(
          'not_a_staff_member',
          'La persona non fa parte del personale della scuola.',
        );
      if (input.classGroupId) {
        const [cls] = await tx
          .select({ schoolYearId: classGroups.schoolYearId })
          .from(classGroups)
          .where(eq(classGroups.id, input.classGroupId));
        if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
        if (cls.schoolYearId !== input.schoolYearId)
          throw badRequest('class_not_in_year', 'La classe non è di quell’anno scolastico.');
      }
      if (input.campusId) {
        const [campus] = await tx
          .select({ id: campuses.id })
          .from(campuses)
          .where(eq(campuses.id, input.campusId));
        if (!campus) throw notFound('campus_not_found', 'Plesso inesistente.');
      }
      await tx.insert(staffAssignments).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        userId: input.userId,
        kind: input.kind,
        title: input.title,
        classGroupId: input.classGroupId ?? null,
        campusId: input.campusId ?? null,
        startsOn: input.startsOn,
        endsOn: input.endsOn ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'staff_assignment.create',
          targetId: id,
          details: { kind: input.kind, userId: input.userId, schoolYearId: input.schoolYearId },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffAssignments).where(eq(staffAssignments.id, id));
      if (!row) throw notFound('staff_assignment_not_found', 'Incarico inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'L’incarico è già stato annullato.');
      await tx
        .update(staffAssignments)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffAssignments.id, id));
      return {
        result: { id },
        record: { action: 'staff_assignment.cancel', targetId: id, details: input },
      };
    });
  }

  /** As it stands today, or on the first or last day of a year not begun or already over. */
  organigram(ctx: SchoolContext, schoolYearId: string): Promise<Organigram> {
    requireAnyRole(ctx, STAFF_MEMBER_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const year = await this.year(tx, schoolYearId);
      const on = organigramDate(year, todayInItaly());

      const leadership = await leadershipOn(tx, on);
      const assignments = await assignmentsOn(tx, schoolYearId, on);

      const classes = await tx
        .select({
          id: classGroups.id,
          level: classGroups.level,
          section: classGroups.section,
          coordinatorId: classGroups.coordinatorId,
          coordinatorName: users.displayName,
        })
        .from(classGroups)
        .leftJoin(users, eq(users.id, classGroups.coordinatorId))
        .where(eq(classGroups.schoolYearId, schoolYearId))
        .orderBy(asc(classGroups.level), asc(classGroups.section));

      const bodies = await tx
        .select({ id: collegialBodies.id, kind: collegialBodies.kind, name: collegialBodies.name })
        .from(collegialBodies)
        .where(
          and(
            eq(collegialBodies.schoolYearId, schoolYearId),
            inArray(collegialBodies.kind, [...GROUP_KINDS]),
            isNull(collegialBodies.cancelledAt),
          ),
        )
        .orderBy(asc(collegialBodies.kind), asc(collegialBodies.name));
      const members =
        bodies.length === 0
          ? []
          : await tx
              .select({
                bodyId: bodyMembers.bodyId,
                userId: bodyMembers.userId,
                displayName: bodyMembers.displayName,
                role: bodyMembers.role,
              })
              .from(bodyMembers)
              .where(
                and(
                  inArray(
                    bodyMembers.bodyId,
                    bodies.map((b) => b.id),
                  ),
                  isNull(bodyMembers.cancelledAt),
                  lte(bodyMembers.startsOn, on),
                  or(isNull(bodyMembers.endsOn), gte(bodyMembers.endsOn, on)),
                ),
              )
              .orderBy(asc(bodyMembers.displayName));

      return {
        schoolYearId,
        leadership,
        assignments,
        coordinators: classes.map((c) => ({
          classGroupId: c.id,
          className: className(c),
          coordinator:
            c.coordinatorId && c.coordinatorName
              ? { userId: c.coordinatorId, displayName: c.coordinatorName }
              : null,
        })),
        groups: bodies.map((b) => ({
          bodyId: b.id,
          kind: b.kind,
          name: b.name,
          // The chair (the referent of the group) first.
          members: members
            .filter((m) => m.bodyId === b.id)
            .sort((x, y) => Number(y.role === 'chair') - Number(x.role === 'chair'))
            .map(({ userId, displayName, role }) => ({ userId, displayName, role })),
        })),
      };
    });
  }

  private async year(tx: TenantTransaction, id: string) {
    const [year] = await tx
      .select({ startsOn: schoolYears.startsOn, endsOn: schoolYears.endsOn })
      .from(schoolYears)
      .where(eq(schoolYears.id, id));
    if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
    return year;
  }
}

/** Today, or the first or last day of a year not begun or already over. */
export function organigramDate(year: { startsOn: string; endsOn: string }, today: string): string {
  return today < year.startsOn ? year.startsOn : today > year.endsOn ? year.endsOn : today;
}

/** The principal, the vicario and the DSGA on `date`, from their roles. */
export async function leadershipOn(tx: TenantTransaction, on: string) {
  const rows = await tx
    .select({ userId: users.id, displayName: users.displayName, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(inArray(memberships.role, [...LEADERSHIP]), validOn(on)))
    .orderBy(asc(memberships.role), asc(users.displayName));
  return rows.map((l) => ({
    userId: l.userId,
    displayName: l.displayName,
    role: l.role as LeadershipRole,
  }));
}

/** The assignments of a school year standing on `date`, in the order of the kinds. */
export async function assignmentsOn(
  tx: TenantTransaction,
  schoolYearId: string,
  on: string,
): Promise<StaffAssignment[]> {
  const rows = await tx
    .select({
      a: staffAssignments,
      displayName: users.displayName,
      level: classGroups.level,
      section: classGroups.section,
      campusName: campuses.name,
    })
    .from(staffAssignments)
    .innerJoin(users, eq(users.id, staffAssignments.userId))
    .leftJoin(classGroups, eq(classGroups.id, staffAssignments.classGroupId))
    .leftJoin(campuses, eq(campuses.id, staffAssignments.campusId))
    .where(
      and(
        eq(staffAssignments.schoolYearId, schoolYearId),
        isNull(staffAssignments.cancelledAt),
        lte(staffAssignments.startsOn, on),
        or(isNull(staffAssignments.endsOn), gte(staffAssignments.endsOn, on)),
      ),
    )
    .orderBy(asc(staffAssignments.title), asc(users.displayName));
  const kindOrder = (k: string) => STAFF_ASSIGNMENT_KINDS.indexOf(k as never);
  rows.sort((x, y) => kindOrder(x.a.kind) - kindOrder(y.a.kind));
  return rows.map(({ a, displayName, level, section, campusName }) => ({
    id: a.id,
    userId: a.userId,
    displayName,
    kind: a.kind,
    title: a.title,
    classGroupId: a.classGroupId,
    className: level !== null && section !== null ? className({ level, section }) : null,
    campusId: a.campusId,
    campusName,
    startsOn: a.startsOn,
    endsOn: a.endsOn,
  }));
}

/** Memberships valid on `date` (open dates count as valid). */
function validOn(date: string) {
  return and(
    or(isNull(memberships.startsOn), lte(memberships.startsOn, date)),
    or(isNull(memberships.endsOn), gte(memberships.endsOn, date)),
  );
}

/** A member of the staff of this school on `date` (RLS hides the memberships of other schools). */
export async function isStaffMember(tx: TenantTransaction, userId: string, date: string) {
  const [row] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        inArray(memberships.role, [...STAFF_MEMBER_ROLES]),
        validOn(date),
      ),
    )
    .limit(1);
  return Boolean(row);
}
