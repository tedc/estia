import { Inject, Injectable } from '@nestjs/common';
import type {
  AddMember,
  CreatedResponse,
  CreateEnrollment,
  CreateGuardianship,
  CreateStudent,
  EndEnrollment,
  Enrollment,
  LinkStudentAccount,
  Member,
  PrincipalHandover,
  SetMemberCampus,
  SetStudentTaxCode,
  Student,
  StudentAccount,
} from '@registro/contracts';
import {
  authAccounts,
  type Database,
  enrollments,
  guardianships,
  memberships,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  addDays,
  checkEnrollmentEnd,
  HIRING_ROLES,
  type HiringRole,
  type Id,
  mayGrantRole,
  newId,
  normalizeTaxCode,
  rolesWith,
} from '@registro/domain';
import { hashPassword } from 'better-auth/crypto';
import { and, asc, eq, gte, inArray, isNull, lte, or, type SQL, sql } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classesKeptOn,
  hasCapability,
  isAdmin,
  requireAnyRole,
  requireClassRegisterAccess,
  STAFF_ADMIN_ROLES,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { AUTH_DATABASE } from '../common/tokens';
import { invitationFor } from '../invitations/invitations';
import type { SchoolContext } from '../school-context/school-context';

/** The name this school wrote for the member (SEC-8); the account's for rows before it. */
const memberName = sql<string>`coalesce(${memberships.displayName}, ${users.displayName})`;

/** The personnel may get the school's own password; families sign in with SPID or CIE. */
const PASSWORD_ROLES = new Set(rolesWith('staff.member'));

@Injectable()
export class PeopleService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(AUTH_DATABASE) private readonly authDb: Database,
  ) {}

  /**
   * Every member for who runs the records; for a teacher (SEC-9) the personnel and the students
   * and guardians of the classes whose register they keep today, nobody else.
   */
  listMembers(ctx: SchoolContext): Promise<Member[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      let scope: SQL | undefined;
      if (!isAdmin(ctx)) {
        const families = await familyUsersOf(tx, await this.studentsKept(tx, ctx));
        scope = or(
          inArray(memberships.role, [...PASSWORD_ROLES]),
          families.length
            ? and(
                inArray(memberships.role, ['student', 'guardian']),
                inArray(memberships.userId, families),
              )
            : undefined,
        );
      }
      return tx
        .select({
          membershipId: memberships.id,
          userId: users.id,
          displayName: memberName,
          email: users.email,
          role: memberships.role,
        })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(scope)
        .orderBy(asc(memberName));
    });
  }

  /** The students enrolled today in the classes whose register this teacher keeps today. */
  private async studentsKept(tx: TenantTransaction, ctx: SchoolContext): Promise<string[]> {
    const today = todayInItaly();
    const classes = [...(await classesKeptOn(tx, ctx, today))];
    if (classes.length === 0) return [];
    const rows = await tx
      .select({ studentId: enrollments.studentId })
      .from(enrollments)
      .where(
        and(
          inArray(enrollments.classGroupId, classes),
          lte(enrollments.startsOn, today),
          or(isNull(enrollments.endsOn), gte(enrollments.endsOn, today)),
        ),
      );
    return [...new Set(rows.map((r) => r.studentId))];
  }

  /** The personnel only (teachers, ATA, presidenza, referents): no families, no students. */
  listStaff(ctx: SchoolContext): Promise<Member[]> {
    requireAnyRole(ctx, [...new Set([...STAFF_ROLES, ...rolesWith('staff.admin')])]);
    return this.actions.read(ctx, (tx) =>
      tx
        .select({
          membershipId: memberships.id,
          userId: users.id,
          displayName: memberName,
          email: users.email,
          role: memberships.role,
        })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(inArray(memberships.role, [...PASSWORD_ROLES]))
        .orderBy(asc(memberName)),
    );
  }

  /**
   * Adds a person with a role. The person may already exist (a parent with children in two
   * schools): they are found by email on the auth connection, which sees accounts but no school
   * data; the role itself is written under RLS for this school. An account that existed before
   * and has no role here takes the role only once it accepts the invitation (SEC-8); the answer
   * is the same either way, and the name is the one this school wrote.
   */
  async addMember(
    ctx: SchoolContext,
    input: AddMember,
  ): Promise<{ userId: string; membershipId: string }> {
    const { userId, created } = await this.prepareMemberAccount(ctx, input);
    const membershipId = newId('membership');
    await this.actions.write(ctx, async (tx) => {
      await tx.insert(memberships).values({
        id: membershipId,
        schoolId: ctx.schoolId,
        userId,
        role: input.role,
        displayName: input.displayName,
        invitedAt: await invitationFor(tx, userId, created),
      });
      return {
        result: null,
        record: {
          action: 'member.add',
          targetId: membershipId,
          details: { userId, role: input.role },
        },
      };
    });
    return { userId, membershipId };
  }

  /**
   * Everything of adding a member but the role itself: who may grant it, and the person, found
   * by email or created on the auth connection (an account without a role in a school sees
   * nothing). The caller writes the membership in its own transaction: an import writes all of
   * them in one, so it is all or nothing.
   */
  async prepareMember(ctx: SchoolContext, input: AddMember): Promise<Id<'user'>> {
    return (await this.prepareMemberAccount(ctx, input)).userId;
  }

  /**
   * As `prepareMember`, and whether the account was created now: the caller writes the role in
   * force for a new account, an invitation for one that existed (`invitationFor`, SEC-8).
   */
  async prepareMemberAccount(
    ctx: SchoolContext,
    input: AddMember,
  ): Promise<{ userId: Id<'user'>; created: boolean }> {
    requireAnyRole(ctx, ADMIN_ROLES);
    if (!mayGrantRole(ctx.effectiveRoles, input.role))
      throw forbidden(
        'principal_required',
        'Questo ruolo lo assegna il dirigente: dirigenza, DSGA, referenti e i ruoli con poteri che non hai. Il dirigente non si nomina dall’API.',
      );
    if (input.password && !PASSWORD_ROLES.has(input.role)) {
      throw badRequest(
        'password_not_allowed',
        'Genitori e studenti accedono con SPID o CIE, senza password.',
      );
    }
    const taxCode = input.taxCode ? normalizeTaxCode(input.taxCode) : null;
    if (input.taxCode && !taxCode)
      throw badRequest('invalid_tax_code', 'Codice fiscale non valido.');

    const { id: userId, created } = await this.findOrCreateUser({ ...input, taxCode });
    // Nobody gives a role to themselves but the principal, who answers for the whole school.
    if (userId === ctx.userId && !ctx.effectiveRoles.includes('principal'))
      throw forbidden('not_for_yourself', 'Un ruolo non si assegna a sé stessi.');
    return { userId, created };
  }

  /**
   * The account of an aspirant hired from the graduatorie d'istituto (PERS-9): the office of the
   * personnel (`staff.admin`) finds or creates the person by email for one of the roles a
   * supplenza gives, never another; the membership is written by the acceptance itself.
   */
  async prepareHiredMember(
    ctx: SchoolContext,
    input: { email: string; displayName: string; taxCode: string; role: HiringRole },
  ): Promise<Id<'user'>> {
    if (!hasCapability(ctx, 'staff.admin') || !HIRING_ROLES.includes(input.role))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    const taxCode = normalizeTaxCode(input.taxCode);
    if (!taxCode) throw badRequest('invalid_tax_code', 'Codice fiscale non valido.');
    // The same person may come back with another address (a past supplenza): the tax code first.
    const [known] = await this.authDb
      .select({ id: users.id })
      .from(users)
      .where(eq(users.taxCode, taxCode));
    const userId =
      (known?.id as Id<'user'> | undefined) ??
      (await this.findOrCreateUser({ ...input, email: input.email.toLowerCase(), taxCode })).id;
    if (userId === ctx.userId)
      throw forbidden('not_for_yourself', 'Un ruolo non si assegna a sé stessi.');
    return userId;
  }

  /**
   * The student signs in with their own account: one account per student, one student per
   * account, never an account that already has another role here (a parent is not their child).
   */
  async linkStudentAccount(
    ctx: SchoolContext,
    studentId: string,
    input: LinkStudentAccount,
  ): Promise<StudentAccount> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const student = await this.actions.read(ctx, async (tx) => {
      const [row] = await tx.select().from(students).where(eq(students.id, studentId));
      return row ?? null;
    });
    if (!student) throw notFound('student_not_found', 'Studente inesistente.');
    if (student.userId)
      throw unprocessable('student_has_account', 'Lo studente ha già un account collegato.');
    const displayName = input.displayName ?? `${student.givenName} ${student.familyName}`;
    const { userId, created } = await this.prepareMemberAccount(ctx, {
      email: input.email,
      displayName,
      role: 'student',
    });
    return this.actions.write(ctx, async (tx) => {
      const [other] = await tx
        .select({ id: students.id })
        .from(students)
        .where(eq(students.userId, userId))
        .limit(1);
      if (other)
        throw unprocessable('account_in_use', 'Questo account è già di un altro studente.');
      const roles = await tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(eq(memberships.userId, userId));
      if (roles.some((r) => r.role !== 'student'))
        throw unprocessable(
          'account_has_other_roles',
          'Questo account ha già un altro ruolo nella scuola: lo studente ne usa uno suo.',
        );
      // An account that existed elsewhere is invited: the student accepts after signing in.
      if (roles.length === 0)
        await tx.insert(memberships).values({
          id: newId('membership'),
          schoolId: ctx.schoolId,
          userId,
          role: 'student',
          displayName,
          invitedAt: await invitationFor(tx, userId, created),
        });
      await tx.update(students).set({ userId }).where(eq(students.id, studentId));
      return {
        result: { studentId, userId },
        record: { action: 'student.account', targetId: studentId, details: { userId } },
      };
    });
  }

  /**
   * Adds or corrects the codice fiscale of a student (pagoPA and SPID need the right one). The
   * old value stays in `audit_log` with the reason: a correction, not an overwrite without trace.
   */
  setStudentTaxCode(
    ctx: SchoolContext,
    studentId: string,
    input: SetStudentTaxCode,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const taxCode = normalizeTaxCode(input.taxCode);
    if (!taxCode) throw badRequest('invalid_tax_code', 'Codice fiscale non valido.');
    return this.actions.write(ctx, async (tx) => {
      const [student] = await tx.select().from(students).where(eq(students.id, studentId));
      if (!student) throw notFound('student_not_found', 'Studente inesistente.');
      if (student.taxCode === taxCode)
        throw unprocessable('tax_code_unchanged', 'Il codice fiscale è già questo.');
      await tx.update(students).set({ taxCode }).where(eq(students.id, studentId));
      return {
        result: { id: studentId },
        record: {
          action: student.taxCode ? 'student.tax_code_correct' : 'student.tax_code_add',
          targetId: studentId,
          details: { previous: student.taxCode, reason: input.reason },
        },
      };
    });
  }

  /**
   * The handover between principals (passaggio di consegne): the outgoing principal names the
   * new one from a date, with the decree; the outgoing principal's role ends the day before. Two
   * principals never overlap, and nobody else hands the school over.
   */
  async handOverPrincipal(
    ctx: SchoolContext,
    input: PrincipalHandover,
  ): Promise<{ userId: string; membershipId: string }> {
    if (!ctx.effectiveRoles.includes('principal'))
      throw forbidden('principal_required', 'Il passaggio di consegne lo fa il dirigente uscente.');
    const today = todayInItaly();
    if (input.from < today)
      throw badRequest('handover_in_past', 'Il passaggio di consegne non si fa nel passato.');
    const taxCode = input.taxCode ? normalizeTaxCode(input.taxCode) : null;
    if (input.taxCode && !taxCode)
      throw badRequest('invalid_tax_code', 'Codice fiscale non valido.');
    const { id: userId, created } = await this.findOrCreateUser({
      email: input.email,
      displayName: input.displayName,
      role: 'principal',
      taxCode,
    });
    if (userId === ctx.userId)
      throw unprocessable('handover_to_yourself', 'Il nuovo dirigente è un’altra persona.');
    const membershipId = newId('membership');
    const lastDay = addDays(input.from, -1);
    await this.actions.write(ctx, async (tx) => {
      const outgoing = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.userId, ctx.userId), eq(memberships.role, 'principal')));
      await tx
        .update(memberships)
        .set({ endsOn: lastDay })
        .where(
          inArray(
            memberships.id,
            outgoing.map((m) => m.id),
          ),
        );
      // A principal with an account elsewhere accepts the school after signing in (SEC-8).
      await tx.insert(memberships).values({
        id: membershipId,
        schoolId: ctx.schoolId,
        userId,
        role: 'principal',
        startsOn: input.from,
        displayName: input.displayName,
        invitedAt: await invitationFor(tx, userId, created),
      });
      return {
        result: null,
        record: {
          action: 'principal.handover',
          targetId: membershipId,
          details: { from: ctx.userId, to: userId, startsOn: input.from, decree: input.decree },
        },
      };
    });
    return { userId, membershipId };
  }

  /** The plesso a member of the personnel works in (campus circulars reach them there). */
  setMemberCampus(
    ctx: SchoolContext,
    membershipId: string,
    input: SetMemberCampus,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, [...new Set([...ADMIN_ROLES, ...STAFF_ADMIN_ROLES])]);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(memberships).where(eq(memberships.id, membershipId));
      if (!row) throw notFound('membership_not_found', 'Ruolo inesistente.');
      if (!rolesWith('staff.member').includes(row.role))
        throw unprocessable('not_personnel', 'Il plesso si assegna al personale della scuola.');
      await tx
        .update(memberships)
        .set({ campusId: input.campusId })
        .where(eq(memberships.id, membershipId));
      return {
        result: { id: membershipId },
        record: { action: 'member.campus', targetId: membershipId, details: input },
      };
    });
  }

  /** Whether the person can already sign in with a password (a credential account). */
  async hasPassword(userId: string): Promise<boolean> {
    const [account] = await this.authDb
      .select({ id: authAccounts.id })
      .from(authAccounts)
      .where(and(eq(authAccounts.userId, userId), eq(authAccounts.providerId, 'credential')))
      .limit(1);
    return Boolean(account);
  }

  /**
   * Every student for who runs the records; for a teacher (SEC-9) the students of the classes
   * whose register they keep today: an empty list without a post or a substitution.
   */
  listStudents(ctx: SchoolContext): Promise<Student[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const kept = isAdmin(ctx) ? null : await this.studentsKept(tx, ctx);
      if (kept && kept.length === 0) return [];
      return tx
        .select({
          id: students.id,
          givenName: students.givenName,
          familyName: students.familyName,
          birthDate: students.birthDate,
        })
        .from(students)
        .where(kept ? inArray(students.id, kept) : undefined)
        .orderBy(asc(students.familyName), asc(students.givenName));
    });
  }

  createStudent(ctx: SchoolContext, input: CreateStudent): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const taxCode = input.taxCode ? normalizeTaxCode(input.taxCode) : null;
    if (input.taxCode && !taxCode)
      throw badRequest('invalid_tax_code', 'Codice fiscale non valido.');
    const id = newId('student');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(students).values({ id, schoolId: ctx.schoolId, ...input, taxCode });
      return { result: { id }, record: { action: 'student.create', targetId: id } };
    });
  }

  /** Students enrolled in a class on `date` (today by default). */
  listClassEnrollments(
    ctx: SchoolContext,
    classGroupId: string,
    date = todayInItaly(),
  ): Promise<Enrollment[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions
      .read(ctx, async (tx) => {
        // Who runs the records, or who keeps the register of the class that day (SEC-9).
        await requireClassRegisterAccess(tx, ctx, classGroupId, date);
        return tx
          .select()
          .from(enrollments)
          .innerJoin(students, eq(students.id, enrollments.studentId))
          .where(
            and(
              eq(enrollments.classGroupId, classGroupId),
              lte(enrollments.startsOn, date),
              or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
            ),
          )
          .orderBy(asc(students.familyName), asc(students.givenName));
      })
      .then((rows) =>
        rows.map(({ enrollments: e, students: s }) => ({
          id: e.id,
          studentId: e.studentId,
          classGroupId: e.classGroupId,
          startsOn: e.startsOn,
          endsOn: e.endsOn,
          student: {
            id: s.id,
            givenName: s.givenName,
            familyName: s.familyName,
            birthDate: s.birthDate,
          },
        })),
      );
  }

  createEnrollment(ctx: SchoolContext, input: CreateEnrollment): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('enrollment');
    return this.actions.write(ctx, async (tx) => {
      const open = await tx
        .select({ id: enrollments.id })
        .from(enrollments)
        .where(and(eq(enrollments.studentId, input.studentId), isNull(enrollments.endsOn)));
      if (open.length > 0) {
        throw badRequest(
          'already_enrolled',
          'Lo studente ha già un’iscrizione aperta: chiudila prima del trasferimento.',
        );
      }
      await tx.insert(enrollments).values({ id, schoolId: ctx.schoolId, ...input });
      return { result: { id }, record: { action: 'enrollment.create', targetId: id } };
    });
  }

  endEnrollment(
    ctx: SchoolContext,
    enrollmentId: string,
    input: EndEnrollment,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [enrollment] = await tx
        .select()
        .from(enrollments)
        .where(eq(enrollments.id, enrollmentId));
      if (!enrollment) throw notFound('enrollment_not_found', 'Iscrizione inesistente.');
      const check = checkEnrollmentEnd({
        startsOn: enrollment.startsOn,
        endsOn: enrollment.endsOn,
        newEnd: input.endsOn,
        reason: input.reason,
        destination: input.destination ?? null,
      });
      if (!check.ok)
        throw badRequest(
          check.reason === 'already_ended' ? 'enrollment_ended' : check.reason,
          {
            already_ended: 'L’iscrizione è già chiusa.',
            end_before_start: 'La fine precede l’inizio.',
            destination_required: 'Per un trasferimento indica la scuola di destinazione.',
          }[check.reason],
        );
      await tx
        .update(enrollments)
        .set({
          endsOn: input.endsOn,
          endReason: input.reason,
          destination: input.destination ?? null,
          endNote: input.note ?? null,
        })
        .where(eq(enrollments.id, enrollmentId));
      return {
        result: { id: enrollmentId },
        record: { action: 'enrollment.end', targetId: enrollmentId, details: input },
      };
    });
  }

  createGuardianship(ctx: SchoolContext, input: CreateGuardianship): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('guardianship');
    return this.actions.write(ctx, async (tx) => {
      const role = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.userId, input.userId), eq(memberships.role, 'guardian')));
      if (role.length === 0) {
        throw badRequest(
          'not_a_guardian',
          'Aggiungi prima la persona alla scuola con il ruolo di genitore.',
        );
      }
      await tx.insert(guardianships).values({ id, schoolId: ctx.schoolId, ...input });
      return { result: { id }, record: { action: 'guardianship.create', targetId: id } };
    });
  }

  /**
   * The account of this email, or a new one. An existing account is never compared with what this
   * school wrote (SEC-8): its name, its tax code and whether it exists stay out of the answer, and
   * nothing of it is changed. The tax code and the password are written on a new account only.
   */
  private async findOrCreateUser(
    input: Omit<AddMember, 'taxCode'> & { taxCode: string | null },
  ): Promise<{ id: Id<'user'>; created: boolean }> {
    // Hashed before the lookup, whether the account exists or not: the time of the answer must not
    // tell this school that it existed (SEC-8). The hash of an existing account is thrown away.
    const passwordHash = input.password ? await hashPassword(input.password) : null;
    const [existing] = await this.authDb
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email));
    if (existing) return { id: existing.id as Id<'user'>, created: false };
    const userId = newId('user');
    // A tax code another account already has is not written (SEC-8): a refusal would tell this
    // school that the code exists on the platform. The identity check at the first SPID or CIE
    // access decides who the person is.
    const [taken] = input.taxCode
      ? await this.authDb
          .select({ id: users.id })
          .from(users)
          .where(eq(users.taxCode, input.taxCode))
          .limit(1)
      : [];
    await this.authDb.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        email: input.email,
        displayName: input.displayName,
        taxCode: taken ? null : input.taxCode,
      });
      if (passwordHash) {
        await tx.insert(authAccounts).values({
          id: newId('authAccount'),
          userId,
          providerId: 'credential',
          accountId: userId,
          password: passwordHash,
        });
      }
    });
    return { id: userId, created: true };
  }
}

/** The accounts of these students and of their guardians: who of the families a teacher sees. */
async function familyUsersOf(tx: TenantTransaction, studentIds: string[]): Promise<string[]> {
  if (studentIds.length === 0) return [];
  const own = await tx
    .select({ userId: students.userId })
    .from(students)
    .where(inArray(students.id, studentIds));
  const guardians = await tx
    .select({ userId: guardianships.userId })
    .from(guardianships)
    .where(inArray(guardianships.studentId, studentIds));
  return [
    ...new Set([...own, ...guardians].map((r) => r.userId).filter((u): u is string => u !== null)),
  ];
}
