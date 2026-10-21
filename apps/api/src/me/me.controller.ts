import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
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
  type SignInMethodsResponse,
  SignInMethodsResponseSchema,
} from '@registro/contracts';
import { type Database, guardianships, students } from '@registro/db';
import { capabilitiesOf, effectiveRoles, type Role } from '@registro/domain';
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Auth } from '../auth/auth';
import { SchoolActions } from '../common/actions';
import { openApiSchema } from '../common/openapi-schema';
import { APP_CONFIG, AUTH, DATABASE } from '../common/tokens';
import type { AppConfig } from '../config';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { requireSession } from '../school-context/session';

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
    return {
      user: { id: session.userId, displayName: session.displayName, email: session.email },
      signInMethod: session.signInMethod,
      schools: groupBySchool(result.rows, session.signInMethod),
    };
  }

  /** My context in the school of the X-School-Id header. */
  @Get('school')
  @UseGuards(SchoolContextGuard)
  @ApiOkResponse({ schema: openApiSchema(SchoolContextResponseSchema) })
  getSchoolContext(@CurrentSchool() context: SchoolContext): SchoolContextResponse {
    return {
      schoolId: context.schoolId,
      userId: context.userId,
      effectiveRoles: context.effectiveRoles,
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
      const columns = {
        id: students.id,
        givenName: students.givenName,
        familyName: students.familyName,
      };
      const children = context.effectiveRoles.includes('guardian')
        ? await tx
            .select(columns)
            .from(guardianships)
            .innerJoin(students, eq(students.id, guardianships.studentId))
            .where(
              and(eq(guardianships.userId, context.userId), eq(guardianships.accessDenied, false)),
            )
        : [];
      const self = context.effectiveRoles.includes('student')
        ? await tx.select(columns).from(students).where(eq(students.userId, context.userId))
        : [];
      return [
        ...children.map((s) => ({ ...s, relation: 'guardian' as const })),
        ...self.map((s) => ({ ...s, relation: 'self' as const })),
      ];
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
