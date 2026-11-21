import { Inject, Injectable } from '@nestjs/common';
import type {
  AddMember,
  AddMemberResponse,
  CreatedResponse,
  CreateEnrollment,
  CreateGuardianship,
  CreateStudent,
  EndEnrollment,
  Enrollment,
  InviteMembers,
  InviteMembersResponse,
  LinkStudentAccount,
  Member,
  PrincipalHandover,
  SetMemberCampus,
  SetMemberTaxCode,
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
  notificationOutbox,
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
  type NotificationKind,
  newId,
  normalizeTaxCode,
  type Role,
  rolesWith,
} from '@registro/domain';
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classesKeptOn,
  hasCapability,
  isAdmin,
  PRESIDENZA_ROLES,
  requireAnyRole,
  requireClassRegisterAccess,
  STAFF_ADMIN_ROLES,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { AUTH_DATABASE, DATABASE } from '../common/tokens';
import { invitationFor, membershipInForce } from '../invitations/invitations';
import { requireRecentSignIn } from '../school-context/recent-sign-in';
import type { SchoolContext } from '../school-context/school-context';

/** The name this school wrote for the member (SEC-8); the account's for rows before it. */
const memberName = sql<string>`coalesce(${memberships.displayName}, ${users.displayName})`;

/**
 * The personnel may sign in with a password of their own, chosen from an invitation; families
 * sign in with SPID or CIE. Nobody chooses another person's password (SEC-2).
 */
const PASSWORD_ROLES = new Set(rolesWith('staff.member'));

/** The person found or created for a role. */
interface MemberAccount {
  userId: Id<'user'>;
  /** Created now: nobody else knew this account. */
  created: boolean;
  /** The codice fiscale the school gave was written on the new account (SEC-1, SEC-8). */
  taxCodeAdded: boolean;
}

/** The roles with powers over the school: presidenza, administration, office of the staff. */
const POWER_ROLES: ReadonlySet<Role> = new Set([
  ...PRESIDENZA_ROLES,
  ...ADMIN_ROLES,
  ...STAFF_ADMIN_ROLES,
]);

@Injectable()
export class PeopleService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(AUTH_DATABASE) private readonly authDb: Database,
    @Inject(DATABASE) private readonly db: Database,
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
   * data; the role itself is written under RLS for this school. The personnel without a password
   * of their own get an invitation to choose it (SEC-2). An account that existed before and has no
   * role here takes the role only once it accepts (SEC-8): it gets a notice by email, and the answer
   * is the same as for a new account (nothing of the existing account is compared or changed).
   */
  async addMember(ctx: SchoolContext, input: AddMember): Promise<AddMemberResponse> {
    const account = await this.prepareMemberAccount(ctx, input);
    const { userId } = account;
    const staff = PASSWORD_ROLES.has(input.role);
    const membershipId = newId('membership');
    const invited = await this.actions.write(ctx, async (tx) => {
      const invitedAt = await invitationFor(tx, userId, account.created);
      const [here] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(eq(memberships.userId, userId))
        .limit(1);
      await tx.insert(memberships).values({
        id: membershipId,
        schoolId: ctx.schoolId,
        userId,
        role: input.role,
        displayName: input.displayName,
        invitedAt,
      });
      // The link to choose a password: a new account of the personnel, or a member of this school
      // without one. An account invited from elsewhere gets only the notice (SEC-8), and the answer
      // says `invited` as for a new account, so it does not tell that the account existed.
      const invite = staff && !invitedAt && (account.created || !(await this.hasPassword(userId)));
      if (invite) await queueAccountMail(tx, ctx.schoolId, userId, 'invitation', userId);
      if (!account.created && !here)
        await queueAccountMail(tx, ctx.schoolId, userId, 'account_notice', ctx.schoolId);
      return {
        result: invitedAt ? staff : invite,
        record: {
          action: 'member.add',
          targetId: membershipId,
          details: {
            userId,
            role: input.role,
            // Neither whether the account existed nor whether the role waits (SEC-8): the
            // presidenza reads this log (SEC-11), and it would be the oracle again.
            newToSchool: !here,
            taxCodeAdded: account.taxCodeAdded,
          },
        },
      };
    });
    return { userId, membershipId, invited };
  }

  /**
   * Everything of adding a member but the role itself: who may grant it, and the person, found
   * by email or created on the auth connection (an account without a role in a school sees
   * nothing). The caller writes the membership in its own transaction: an import writes all of
   * them in one, so it is all or nothing.
   */
  async prepareMember(ctx: SchoolContext, input: AddMember): Promise<Id<'user'>> {
    return this.prepareMemberAccount(ctx, input).then((account) => account.userId);
  }

  /**
   * As `prepareMember`, and whether the account was created now: the caller writes the role in
   * force for a new account, an invitation for one that existed (`invitationFor`, SEC-8).
   */
  async prepareMemberAccount(ctx: SchoolContext, input: AddMember): Promise<MemberAccount> {
    requireAnyRole(ctx, ADMIN_ROLES);
    if (!mayGrantRole(ctx.effectiveRoles, input.role))
      throw forbidden(
        'principal_required',
        'Questo ruolo lo assegna il dirigente: dirigenza, DSGA, referenti e i ruoli con poteri che non hai. Il dirigente non si nomina dall’API.',
      );
    const taxCode = input.taxCode ? normalizeTaxCode(input.taxCode) : null;
    if (input.taxCode && !taxCode)
      throw badRequest('invalid_tax_code', 'Codice fiscale non valido.');
    // A role with powers over the school wants a recent sign-in (SEC-5).
    if (POWER_ROLES.has(input.role))
      await this.actions.read(ctx, (tx) => requireRecentSignIn(tx, ctx));

    const account = await this.findOrCreateUser({ ...input, taxCode });
    // Nobody gives a role to themselves but the principal, who answers for the whole school.
    if (account.userId === ctx.userId && !ctx.effectiveRoles.includes('principal'))
      throw forbidden('not_for_yourself', 'Un ruolo non si assegna a sé stessi.');
    return account;
  }

  /**
   * Registers the codice fiscale of a member of the school who has none (SEC-1): from then on
   * SPID and CIE sign them in, and only with that codice. The office reads it from the
   * documents the school holds; the person gets a notice by email.
   */
  async setMemberTaxCode(
    ctx: SchoolContext,
    userId: string,
    input: SetMemberTaxCode,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const taxCode = normalizeTaxCode(input.taxCode);
    if (!taxCode) throw badRequest('invalid_tax_code', 'Codice fiscale non valido.');
    // A person invited and not yet accepted is not a member (SEC-8): their account says nothing.
    const member = await this.actions.read(ctx, (tx) =>
      tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.userId, userId), membershipInForce))
        .limit(1),
    );
    if (member.length === 0)
      throw notFound('member_not_found', 'Nessuna persona con un ruolo nella scuola.');
    const [person] = await this.authDb
      .select({ taxCode: users.taxCode })
      .from(users)
      .where(eq(users.id, userId));
    if (person?.taxCode === taxCode)
      throw unprocessable('tax_code_unchanged', 'Il codice fiscale è già questo.');
    if (person?.taxCode)
      throw unprocessable(
        'tax_code_mismatch',
        'Questa persona ha già un altro codice fiscale: la scuola non lo sostituisce.',
      );
    await this.bindTaxCode(ctx, userId as Id<'user'>, taxCode);
    return this.actions.write(ctx, async (tx) => {
      await queueAccountMail(tx, ctx.schoolId, userId, 'account_notice', ctx.schoolId);
      return {
        result: { id: userId },
        record: { action: 'member.tax_code_add', targetId: userId, details: { userId } },
      };
    });
  }

  /**
   * Writes the codice fiscale on a person who has none. Only the person's only school does it:
   * otherwise the codice would open, through SPID or CIE, the person's other schools to whoever
   * owns it (SEC-1). A codice already of another person is refused.
   */
  private async bindTaxCode(
    ctx: SchoolContext,
    userId: Id<'user'>,
    taxCode: string,
  ): Promise<void> {
    // The roles in force and the invitations still open: an invitation accepted later would let
    // the codice open that school too.
    const schoolsOf = await this.db.execute<{ school_id: string }>(
      sql`select school_id from registro_memberships_of(${userId})
          union select school_id from registro_invitations_of(${userId})`,
    );
    if (schoolsOf.rows.some((row) => row.school_id !== ctx.schoolId))
      throw unprocessable(
        'tax_code_other_school',
        'Questa persona ha un ruolo anche in un’altra scuola e non ha il codice fiscale: per sicurezza non lo registra una scuola sola.',
      );
    const [other] = await this.authDb
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.taxCode, taxCode), ne(users.id, userId)))
      .limit(1);
    if (other)
      throw unprocessable(
        'tax_code_in_use',
        'Questo codice fiscale è già di un’altra persona registrata, con un’altra email.',
      );
    const bound = await this.authDb
      .update(users)
      .set({ taxCode, updatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.taxCode)))
      .returning({ id: users.id });
    if (bound.length === 0)
      throw unprocessable('tax_code_mismatch', 'Questa persona ha già un codice fiscale.');
  }

  /**
   * A new invitation to choose the password (SEC-2): for the members of the personnel named, or
   * for all those of the school who have no password of their own. Each one is a single-use link
   * the worker makes at delivery.
   */
  async inviteMembers(ctx: SchoolContext, input: InviteMembers): Promise<InviteMembersResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const staff = await this.actions.read(ctx, (tx) =>
      tx
        .selectDistinct({ userId: memberships.userId })
        .from(memberships)
        .where(
          and(
            inArray(memberships.role, [...PASSWORD_ROLES]),
            or(isNull(memberships.endsOn), gte(memberships.endsOn, todayInItaly())),
            // An invited account gets no link to choose a password until it accepts (SEC-8).
            membershipInForce,
          ),
        ),
    );
    const ofSchool = new Set(staff.map((s) => s.userId));
    let targets: string[];
    if (input.userIds) {
      if (input.userIds.some((id) => !ofSchool.has(id)))
        throw unprocessable(
          'not_personnel',
          'L’invito si manda al personale della scuola: genitori e studenti entrano con SPID o CIE.',
        );
      targets = [...new Set(input.userIds)];
    } else {
      targets = [];
      for (const id of ofSchool) if (!(await this.hasPassword(id))) targets.push(id);
    }
    const invited = targets.filter((id) => id !== ctx.userId);
    if (invited.length === 0) return { invited };
    return this.actions.write(ctx, async (tx) => {
      for (const userId of invited)
        await queueAccountMail(tx, ctx.schoolId, userId, 'invitation', userId);
      return {
        result: { invited },
        record: { action: 'member.invite', targetId: ctx.schoolId, details: { userIds: invited } },
      };
    });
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
      (await this.findOrCreateUser({ ...input, email: input.email.toLowerCase(), taxCode })).userId;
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
    // The student's codice fiscale goes on a new account (SEC-1): SPID and CIE match it, never the
    // email alone. An account that existed is not changed (SEC-8): the office registers it later.
    const account = await this.prepareMemberAccount(ctx, {
      email: input.email,
      displayName,
      role: 'student',
      ...(student.taxCode ? { taxCode: student.taxCode } : {}),
    });
    const { userId } = account;
    return this.actions.write(ctx, async (tx) => {
      await checkStudentAccount(tx, userId);
      const roles = await tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(eq(memberships.userId, userId));
      // An account that existed elsewhere is invited: the student accepts after signing in.
      if (roles.length === 0)
        await tx.insert(memberships).values({
          id: newId('membership'),
          schoolId: ctx.schoolId,
          userId,
          role: 'student',
          displayName,
          invitedAt: await invitationFor(tx, userId, account.created),
        });
      await tx.update(students).set({ userId }).where(eq(students.id, studentId));
      return {
        result: { studentId, userId },
        record: {
          action: 'student.account',
          targetId: studentId,
          details: {
            userId,
            taxCodeAdded: account.taxCodeAdded,
          },
        },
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
    const account = await this.findOrCreateUser({
      email: input.email,
      displayName: input.displayName,
      taxCode,
    });
    const { userId } = account;
    if (userId === ctx.userId)
      throw unprocessable('handover_to_yourself', 'Il nuovo dirigente è un’altra persona.');
    const membershipId = newId('membership');
    const lastDay = addDays(input.from, -1);
    await this.actions.write(ctx, async (tx) => {
      await requireRecentSignIn(tx, ctx);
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
        invitedAt: await invitationFor(tx, userId, account.created),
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

  /**
   * Whether the person can sign in with a password of their own: a credential account with a
   * password that no office chose (SEC-2 invalidated those).
   */
  async hasPassword(userId: string): Promise<boolean> {
    const [account] = await this.authDb
      .select({ id: authAccounts.id })
      .from(authAccounts)
      .where(
        and(
          eq(authAccounts.userId, userId),
          eq(authAccounts.providerId, 'credential'),
          isNotNull(authAccounts.password),
          isNull(authAccounts.passwordInvalidatedAt),
        ),
      )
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
   * The account of this email, or a new one without any credential: the password comes only from
   * the invitation the person uses (SEC-2), SPID and CIE only through the codice fiscale. An
   * existing account is never compared with what this school wrote (SEC-8): its name, its codice
   * fiscale and whether it exists stay out of the answer, and nothing of it is changed. The codice
   * fiscale is written on a new account only, and only if no other account has it.
   */
  private async findOrCreateUser(input: {
    email: string;
    displayName: string;
    taxCode: string | null;
  }): Promise<MemberAccount> {
    const [existing] = await this.authDb
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email));
    if (existing) return { userId: existing.id as Id<'user'>, created: false, taxCodeAdded: false };
    // A codice another account already has is not written (SEC-8): a refusal would tell this
    // school that the codice exists on the platform. The identity check at the first SPID or CIE
    // access decides who the person is.
    const [taken] = input.taxCode
      ? await this.authDb
          .select({ id: users.id })
          .from(users)
          .where(eq(users.taxCode, input.taxCode))
          .limit(1)
      : [];
    const userId = newId('user');
    await this.authDb.insert(users).values({
      id: userId,
      email: input.email,
      displayName: input.displayName,
      taxCode: taken ? null : input.taxCode,
    });
    return { userId, created: true, taxCodeAdded: Boolean(input.taxCode && !taken) };
  }
}

/** The account a student signs in with is theirs only: not another student's, not a parent's. */
async function checkStudentAccount(tx: TenantTransaction, userId: string): Promise<void> {
  const [other] = await tx
    .select({ id: students.id })
    .from(students)
    .where(eq(students.userId, userId))
    .limit(1);
  if (other) throw unprocessable('account_in_use', 'Questo account è già di un altro studente.');
  const roles = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(eq(memberships.userId, userId));
  if (roles.some((r) => r.role !== 'student'))
    throw unprocessable(
      'account_has_other_roles',
      'Questo account ha già un altro ruolo nella scuola: lo studente ne usa uno suo.',
    );
}

/**
 * An email about the person's own account, by email and at once (never a preference): the
 * invitation to choose the password, or a notice (added to a school, codice fiscale registered).
 */
async function queueAccountMail(
  tx: TenantTransaction,
  schoolId: string,
  userId: string,
  kind: Extract<NotificationKind, 'invitation' | 'account_notice'>,
  targetId: string,
): Promise<void> {
  await tx.insert(notificationOutbox).values({
    id: newId('notification'),
    schoolId,
    userId,
    kind,
    channel: 'email',
    targetId,
    mode: 'immediate',
  });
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
