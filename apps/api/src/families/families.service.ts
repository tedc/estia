import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreatePickupDelegation,
  DenyGuardianAccess,
  GuardianConsent,
  GuardianConsentState,
  GuardianSettings,
  PickupDelegation,
  StudentGuardians,
} from '@registro/contracts';
import {
  adultStudentConsents,
  guardianships,
  pickupDelegations,
  schools,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import { adulthoodDate, checkPickupDelegation, isAdult, newId } from '@registro/domain';
import { and, asc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  isAdmin,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound } from '../common/api-errors';
import {
  consentHistory,
  guardianMayAct,
  guardianPolicy,
  type StoredConsent,
  studentConsents,
} from '../common/guardians';
import { requireFamilyChannel } from '../family-requests/family-acts';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { familyActPolicyOf } from '../school-settings/criteria';

/**
 * Families and guardianship: the guardians of a student (an excluded one shown only to the
 * administration), the school's rule for students of age, pickup delegations.
 */
@Injectable()
export class FamiliesService {
  constructor(private readonly actions: SchoolActions) {}

  settings(ctx: SchoolContext): Promise<GuardianSettings> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [school] = await tx
        .select({
          adultGuardianAccess: schools.adultGuardianAccess,
          adultGuardiansCanJustify: schools.adultGuardiansCanJustify,
          adultStudentsChoose: schools.adultStudentsChoose,
        })
        .from(schools);
      return (
        school ?? {
          adultGuardianAccess: 'full',
          adultGuardiansCanJustify: false,
          adultStudentsChoose: true,
        }
      );
    });
  }

  updateSettings(ctx: SchoolContext, input: GuardianSettings): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await tx
        .update(schools)
        .set({
          adultGuardianAccess: input.adultGuardianAccess,
          adultGuardiansCanJustify: input.adultGuardiansCanJustify,
          // Left out by an older client: stays as it is.
          ...(input.adultStudentsChoose === undefined
            ? {}
            : { adultStudentsChoose: input.adultStudentsChoose }),
        })
        .where(eq(schools.id, ctx.schoolId));
      return {
        result: { id: ctx.schoolId },
        record: { action: 'school.guardian_settings', targetId: ctx.schoolId, details: input },
      };
    });
  }

  /** The administration and the student's teachers; an excluded guardian only for the former. */
  guardians(ctx: SchoolContext, studentId: string): Promise<StudentGuardians> {
    return this.actions.read(ctx, async (tx) => {
      const relation = await relationToStudent(tx, ctx, studentId, todayInItaly());
      if (relation !== 'admin' && relation !== 'teacher')
        throw forbidden('not_your_student', 'Non puoi vedere i tutori di questo studente.');
      const [student] = await tx.select().from(students).where(eq(students.id, studentId));
      if (!student) throw notFound('student_not_found', 'Studente inesistente.');
      const rows = await tx
        .select({ g: guardianships, displayName: users.displayName })
        .from(guardianships)
        .innerJoin(users, eq(users.id, guardianships.userId))
        .where(eq(guardianships.studentId, studentId))
        .orderBy(asc(guardianships.createdAt));
      const policy = await guardianPolicy(tx);
      const consent = policy.adultStudentsChoose
        ? (await studentConsents(tx, [studentId])).get(studentId)
        : undefined;
      return {
        studentId,
        adulthoodDate: adulthoodDate(student.birthDate),
        isAdult: isAdult(student.birthDate, todayInItaly()),
        studentUserId: student.userId,
        studentConsent: consent ? consentOf(consent) : null,
        guardians: rows
          .filter((r) => relation === 'admin' || !r.g.accessDenied)
          .map(({ g, displayName }) => ({
            guardianshipId: g.id,
            userId: g.userId,
            displayName,
            relationship: g.relationship,
            canJustify: g.canJustify,
            receivesCommunications: g.receivesCommunications,
            accessDenied: g.accessDenied,
            accessDeniedReason: relation === 'admin' ? g.accessDeniedReason : null,
          })),
      };
    });
  }

  /** What the student of age sees about their guardians: themselves and the administration. */
  consentState(ctx: SchoolContext, studentId: string): Promise<GuardianConsentState> {
    return this.actions.read(ctx, async (tx) => {
      const student = await this.studentOf(tx, studentId);
      if (student.userId !== ctx.userId && !isAdmin(ctx))
        throw forbidden('not_your_student', 'Solo lo studente vede le sue scelte.');
      const policy = await guardianPolicy(tx);
      const history = await consentHistory(tx, [studentId]);
      const latest = history[0];
      return {
        studentId,
        adulthoodDate: adulthoodDate(student.birthDate),
        isAdult: isAdult(student.birthDate, todayInItaly()),
        studentsChoose: policy.adultStudentsChoose,
        schoolDefault: policy.adultAccess,
        studentConsent: policy.adultStudentsChoose && latest ? consentOf(latest) : null,
        history: history.map(consentOf),
      };
    });
  }

  /**
   * The student of age chooses what their guardians still see. Only the student, never a
   * guardian nor the school for them. An act: the new choice is a new row, the old one stays.
   */
  chooseConsent(
    ctx: SchoolContext,
    studentId: string,
    input: GuardianConsent,
  ): Promise<CreatedResponse> {
    const id = newId('adultStudentConsent');
    return this.actions.write(ctx, async (tx) => {
      const student = await this.studentOf(tx, studentId);
      if (student.userId !== ctx.userId)
        throw forbidden('not_your_student', 'Sceglie solo lo studente, con il suo accesso.');
      if (!isAdult(student.birthDate, todayInItaly()))
        throw badRequest('student_not_of_age', 'Potrai scegliere quando sarai maggiorenne.');
      const policy = await guardianPolicy(tx);
      if (!policy.adultStudentsChoose)
        throw forbidden(
          'consent_not_offered',
          'La scuola non fa scegliere gli studenti maggiorenni: chiedi alla segreteria.',
        );
      await tx.insert(adultStudentConsents).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        record: input.record,
        communications: input.communications,
        decidedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'student.guardian_consent',
          targetId: id,
          details: { studentId, ...input },
        },
      };
    });
  }

  denyAccess(ctx: SchoolContext, id: string, input: DenyGuardianAccess): Promise<CreatedResponse> {
    return this.setAccess(ctx, id, true, input.reason);
  }

  restoreAccess(
    ctx: SchoolContext,
    id: string,
    input: DenyGuardianAccess,
  ): Promise<CreatedResponse> {
    return this.setAccess(ctx, id, false, input.reason);
  }

  createDelegation(
    ctx: SchoolContext,
    studentId: string,
    input: CreatePickupDelegation,
  ): Promise<CreatedResponse> {
    const id = newId('pickupDelegation');
    return this.actions.write(ctx, async (tx) => {
      await this.requireDelegator(tx, ctx, studentId);
      // The guardian delegates in the register only if the school takes it there (HYB-5); the
      // office enters a paper form with `POST /students/:id/pickup-delegations/paper`.
      if (!isAdmin(ctx))
        requireFamilyChannel(
          (await familyActPolicyOf(tx)).pickupDelegation,
          'register',
          'pickupDelegation',
        );
      const [student] = await tx.select().from(students).where(eq(students.id, studentId));
      if (!student) throw notFound('student_not_found', 'Studente inesistente.');
      const check = checkPickupDelegation({
        validFrom: input.validFrom,
        validTo: input.validTo ?? null,
        studentBirthDate: student.birthDate,
      });
      if (!check.ok)
        throw badRequest(
          check.reason,
          check.reason === 'student_of_age'
            ? 'Lo studente è maggiorenne: non serve una delega.'
            : 'Date in ordine.',
        );
      await tx.insert(pickupDelegations).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        delegateName: input.delegateName,
        identityDocument: input.identityDocument,
        validFrom: input.validFrom,
        validTo: input.validTo ?? null,
        grantedBy: ctx.userId,
      });
      // The document number stays out of the audit log.
      return {
        result: { id },
        record: { action: 'pickup_delegation.create', targetId: id, details: { studentId } },
      };
    });
  }

  cancelDelegation(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(pickupDelegations).where(eq(pickupDelegations.id, id));
      if (!row) throw notFound('pickup_delegation_not_found', 'Delega inesistente.');
      await this.requireDelegator(tx, ctx, row.studentId);
      await tx
        .update(pickupDelegations)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(pickupDelegations.id, id));
      return {
        result: { id },
        record: { action: 'pickup_delegation.cancel', targetId: id, details: input },
      };
    });
  }

  /** The delegations valid on `on` (all of them without a date). */
  delegations(ctx: SchoolContext, studentId: string, on?: string): Promise<PickupDelegation[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const [student] = await tx
        .select({ birthDate: students.birthDate })
        .from(students)
        .where(eq(students.id, studentId));
      // Of age, the student leaves on their own: no delegation stands any more.
      if (on && student && isAdult(student.birthDate, on)) return [];
      const excluded = new Set(
        (
          await tx
            .select({ userId: guardianships.userId })
            .from(guardianships)
            .where(
              and(eq(guardianships.studentId, studentId), eq(guardianships.accessDenied, true)),
            )
        ).map((g) => g.userId),
      );
      const all = await tx
        .select()
        .from(pickupDelegations)
        .where(
          and(
            eq(pickupDelegations.studentId, studentId),
            on
              ? and(
                  isNull(pickupDelegations.cancelledAt),
                  lte(pickupDelegations.validFrom, on),
                  or(isNull(pickupDelegations.validTo), gte(pickupDelegations.validTo, on)),
                )
              : undefined,
          ),
        )
        .orderBy(asc(pickupDelegations.validFrom));
      // A delegation given by a guardian the court excluded no longer stands (on paper: signed).
      const rows = on ? all.filter((r) => !excluded.has(r.signedBy ?? r.grantedBy)) : all;
      return rows.map((r) => ({
        id: r.id,
        studentId: r.studentId,
        delegateName: r.delegateName,
        identityDocument: r.identityDocument,
        validFrom: r.validFrom,
        validTo: r.validTo,
        grantedBy: r.grantedBy,
        paper: r.signedBy && r.signedOn ? { signedBy: r.signedBy, signedOn: r.signedOn } : null,
        cancellation: cancellationOf(r),
      }));
    });
  }

  private setAccess(ctx: SchoolContext, id: string, denied: boolean, reason: string) {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(guardianships).where(eq(guardianships.id, id));
      if (!row) throw notFound('guardianship_not_found', 'Tutela inesistente.');
      await tx
        .update(guardianships)
        .set({ accessDenied: denied, accessDeniedReason: denied ? reason : null })
        .where(eq(guardianships.id, id));
      // The pickup delegations that guardian gave for the student fall with the exclusion.
      if (denied)
        await tx
          .update(pickupDelegations)
          .set(cancellationBy(ctx, 'Tutore escluso dalla responsabilità genitoriale'))
          .where(
            and(
              eq(pickupDelegations.studentId, row.studentId),
              or(
                eq(pickupDelegations.grantedBy, row.userId),
                eq(pickupDelegations.signedBy, row.userId),
              ),
              isNull(pickupDelegations.cancelledAt),
            ),
          );
      return {
        result: { id },
        record: {
          action: denied ? 'guardianship.deny_access' : 'guardianship.restore_access',
          targetId: id,
          details: { studentId: row.studentId, reason },
        },
      };
    });
  }

  private async studentOf(tx: TenantTransaction, studentId: string) {
    const [student] = await tx
      .select({ userId: students.userId, birthDate: students.birthDate })
      .from(students)
      .where(eq(students.id, studentId));
    if (!student) throw notFound('student_not_found', 'Studente inesistente.');
    return student;
  }

  private async requireDelegator(tx: TenantTransaction, ctx: SchoolContext, studentId: string) {
    if (isAdmin(ctx)) return;
    if (await guardianMayAct(tx, ctx.userId, studentId, 'delegate', todayInItaly())) return;
    throw forbidden('may_not_delegate', 'Delega un genitore o tutore di uno studente minorenne.');
  }
}

function consentOf(c: StoredConsent) {
  return {
    id: c.id,
    record: c.record,
    communications: c.communications,
    decidedAt: c.decidedAt.toISOString(),
  };
}
