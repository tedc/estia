import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type MeResponse,
  MeResponseSchema,
  type MeSchool,
  type SchoolContextResponse,
  SchoolContextResponseSchema,
} from '@registro/contracts';
import type { Database } from '@registro/db';
import { effectiveRoles, type Role } from '@registro/domain';
import { sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { Auth } from '../auth/auth';
import { openApiSchema } from '../common/openapi-schema';
import { AUTH, DATABASE } from '../common/tokens';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { requireSession } from '../school-context/session';

@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DATABASE) private readonly db: Database,
  ) {}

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
