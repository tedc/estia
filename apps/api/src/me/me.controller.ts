import { Body, Controller, Get, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type MeResponse,
  MeResponseSchema,
  type MeSchool,
  type MyPermissions,
  MyPermissionsSchema,
  type MyStudent,
  MyStudentSchema,
  type SchoolContextResponse,
  SchoolContextResponseSchema,
  type SecondFactorEnrollmentLink,
  SecondFactorEnrollmentLinkSchema,
  type SecondFactorQr,
  type SecondFactorQrRequest,
  SecondFactorQrRequestSchema,
  SecondFactorQrSchema,
  type SignInMethodsResponse,
  SignInMethodsResponseSchema,
} from '@registro/contracts';
import { classGroups, type Database, schools, students, withTenant } from '@registro/db';
import {
  capabilitiesOf,
  effectiveRoles,
  hasSecondFactor,
  type Id,
  isAdult,
  justificationForms,
  qrEncode,
  qrRows,
  type Role,
  rolesWithSecondFactor,
  schoolSignInPolicy,
} from '@registro/domain';
import { eq, inArray, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Auth } from '../auth/auth';
import { classOfStudent, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { guardedStudents } from '../common/guardians';
import { openApiSchema } from '../common/openapi-schema';
import { APP_CONFIG, AUTH, DATABASE } from '../common/tokens';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { AppConfig } from '../config';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { requireSession } from '../school-context/session';
import { justificationChannelOf } from '../school-settings/criteria';
import { queueEnrollmentLink } from './enrollment-link';

@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DATABASE) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly actions: SchoolActions,
  ) {}

  /** Which sign-in buttons the web app shows. Public: needed before signing in. */
  @Get('sign-in-methods')
  @ApiOkResponse({ schema: openApiSchema(SignInMethodsResponseSchema) })
  signInMethods(): SignInMethodsResponse {
    return {
      password: true,
      spid: Boolean(this.config.SPID_OIDC_DISCOVERY_URL),
      cie: Boolean(this.config.CIE_OIDC_DISCOVERY_URL),
    };
  }

  /** Who I am and where I can act: what the school picker needs, before a school is chosen. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(MeResponseSchema) })
  async getMe(@Req() request: FastifyRequest): Promise<MeResponse> {
    const session = await requireSession(this.auth, request);
    const result = await this.db.execute<{ school_id: string; school_name: string; role: Role }>(
      sql`select school_id, school_name, role from registro_memberships_of(${session.userId})`,
    );
    const schoolsOfMe = groupBySchool(result.rows, session.signInMethod);
    // Each school's own rules, as SchoolContextGuard applies them: the roles it keeps for SPID
    // and CIE, and those that need the second factor (SEC-4).
    const satisfied = hasSecondFactor(session.signInMethod, session.secondFactor);
    for (const school of schoolsOfMe) {
      const [rules] = await withTenant(this.db, school.schoolId as Id<'school'>, (tx) =>
        tx
          .select({
            disabled: schools.passwordDisabledRoles,
            secondFactor: schools.secondFactorRoles,
          })
          .from(schools),
      );
      const byMethod = effectiveRoles(
        school.roles,
        session.signInMethod,
        schoolSignInPolicy(rules?.disabled ?? []),
      );
      school.effectiveRoles = rolesWithSecondFactor(byMethod, rules?.secondFactor ?? [], satisfied);
      school.secondFactorMissing = school.effectiveRoles.length < byMethod.length;
    }
    return {
      user: { id: session.userId, displayName: session.displayName, email: session.email },
      signInMethod: session.signInMethod,
      secondFactor: { enabled: session.twoFactorEnabled, used: session.secondFactor !== null },
      schools: schoolsOfMe,
    };
  }

  /**
   * The QR code of the authenticator app I am setting up (SEC-4), drawn here so the secret in
   * the link never reaches a third-party service. Only for a signed-in person; nothing is kept.
   */
  @Post('second-factor/qr')
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchema(SecondFactorQrSchema) })
  async secondFactorQr(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(SecondFactorQrRequestSchema)) body: SecondFactorQrRequest,
  ): Promise<SecondFactorQr> {
    await requireSession(this.auth, request);
    const qr = qrEncode(body.uri, { errorCorrection: 'M' });
    return { qrRows: qr.ok ? qrRows(qr.code) : [] };
  }

  /**
   * A link by email to choose my password again, so that this password may then set up my first
   * authenticator app (SEC-4): the password alone is not enough to bind one.
   */
  @Post('second-factor/enrollment-link')
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchema(SecondFactorEnrollmentLinkSchema) })
  async secondFactorEnrollmentLink(
    @Req() request: FastifyRequest,
  ): Promise<SecondFactorEnrollmentLink> {
    const session = await requireSession(this.auth, request);
    return queueEnrollmentLink(this.db, session.userId);
  }

  /** My context in the school of the X-School-Id header, with its name and ministry code. */
  @Get('school')
  @UseGuards(SchoolContextGuard)
  @ApiOkResponse({ schema: openApiSchema(SchoolContextResponseSchema) })
  async getSchoolContext(@CurrentSchool() context: SchoolContext): Promise<SchoolContextResponse> {
    const [school] = await this.actions.read(context, (tx) =>
      tx.select({ name: schools.name, ministryCode: schools.ministryCode }).from(schools),
    );
    return {
      schoolId: context.schoolId,
      userId: context.userId,
      effectiveRoles: context.effectiveRoles,
      schoolName: school?.name ?? '',
      ministryCode: school?.ministryCode ?? '',
    };
  }

  /** What I may do in the school of the X-School-Id header: capabilities of my effective roles. */
  @Get('permissions')
  @UseGuards(SchoolContextGuard)
  @ApiOkResponse({ schema: openApiSchema(MyPermissionsSchema) })
  getPermissions(@CurrentSchool() context: SchoolContext): MyPermissions {
    return {
      schoolId: context.schoolId,
      effectiveRoles: context.effectiveRoles,
      capabilities: capabilitiesOf(context.effectiveRoles),
    };
  }

  /** The students this person follows in the school: their children, or themselves. */
  @Get('students')
  @UseGuards(SchoolContextGuard)
  @ApiOkResponse({ schema: openApiSchema(z.array(MyStudentSchema)) })
  myStudents(@CurrentSchool() context: SchoolContext): Promise<MyStudent[]> {
    return this.actions.read(context, async (tx) => {
      const today = todayInItaly();
      // A guardian sees a child while they may act on the record: not when excluded by a court,
      // nor for a student of age when the school says so (the same rule as every other read).
      const followed = context.effectiveRoles.includes('guardian')
        ? await guardedStudents(tx, context.userId, null, 'record', today)
        : new Set<string>();
      const justifying = context.effectiveRoles.includes('guardian')
        ? await guardedStudents(tx, context.userId, [...followed], 'justify', today)
        : new Set<string>();
      const children = followed.size
        ? await tx
            .select()
            .from(students)
            .where(inArray(students.id, [...followed]))
        : [];
      const self = context.effectiveRoles.includes('student')
        ? await tx.select().from(students).where(eq(students.userId, context.userId))
        : [];
      const all = [
        ...children.map((s) => ({ s, relation: 'guardian' as const })),
        ...self.map((s) => ({ s, relation: 'self' as const })),
      ];
      // Where the school takes justifications (HYB-4): with the booklet only, no button.
      const channel = await justificationChannelOf(tx);
      const inRegister = justificationForms(channel).familyInRegister;
      const result: MyStudent[] = [];
      for (const { s, relation } of all) {
        const classGroupId = await classOfStudent(tx, s.id, today);
        const [cls] = classGroupId
          ? await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId))
          : [];
        const adult = isAdult(s.birthDate, today);
        result.push({
          id: s.id,
          givenName: s.givenName,
          familyName: s.familyName,
          relation,
          classGroupId,
          className: cls ? `${cls.level}ª ${cls.section}` : null,
          isAdult: adult,
          mayJustify: inRegister && (relation === 'self' ? adult : justifying.has(s.id)),
          justificationChannel: channel,
        });
      }
      return result;
    });
  }
}

function groupBySchool(
  rows: { school_id: string; school_name: string; role: Role }[],
  method: MeResponse['signInMethod'],
): MeSchool[] {
  const bySchool = new Map<string, MeSchool>();
  for (const row of rows) {
    const school = bySchool.get(row.school_id) ?? {
      schoolId: row.school_id,
      schoolName: row.school_name,
      roles: [],
      effectiveRoles: [],
    };
    school.roles.push(row.role);
    bySchool.set(row.school_id, school);
  }
  for (const school of bySchool.values())
    school.effectiveRoles = effectiveRoles(school.roles, method);
  return [...bySchool.values()];
}
