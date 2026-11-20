import { Body, Controller, Get, Inject, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CloseMemberSessions,
  CloseMemberSessionsSchema,
  type CloseMySessions,
  CloseMySessionsSchema,
  MySessionListSchema,
  SessionsClosedSchema,
  type SetDisplayName,
  SetDisplayNameSchema,
} from '@registro/contracts';
import type { FastifyRequest } from 'fastify';
import type { Auth } from '../auth/auth';
import { openApiSchema } from '../common/openapi-schema';
import { AUTH } from '../common/tokens';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { requireSession } from '../school-context/session';
import { SessionsService } from './sessions.service';

/** My devices and «Esci da tutti i dispositivi» (SEC-5): no school needed, only my session. */
@ApiTags('me')
@Controller('me/sessions')
export class MySessionsController {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly sessions: SessionsService,
  ) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(MySessionListSchema) })
  async list(@Req() request: FastifyRequest) {
    return this.sessions.mine(await requireSession(this.auth, request));
  }

  @Post('close')
  @ApiOkResponse({ schema: openApiSchema(SessionsClosedSchema) })
  async close(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(CloseMySessionsSchema)) body: CloseMySessions,
  ) {
    return this.sessions.closeMine(await requireSession(this.auth, request), body);
  }
}

/** What the school does on a member's account: close their sessions, change their name. */
@ApiTags('people')
@Controller('members/:userId')
@UseGuards(SchoolContextGuard)
export class MemberAccountController {
  constructor(private readonly sessions: SessionsService) {}

  /** The presidenza closes every session of the member (SEC-5), in `audit_log`. */
  @Post('sessions/close')
  @ApiOkResponse({ schema: openApiSchema(SessionsClosedSchema) })
  closeSessions(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(CloseMemberSessionsSchema)) body: CloseMemberSessions,
  ) {
    return this.sessions.closeMember(ctx, userId, body);
  }

  /** The office changes the name the member shows (SEC-6), in `audit_log`. */
  @Post('display-name')
  setDisplayName(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(SetDisplayNameSchema)) body: SetDisplayName,
  ) {
    return this.sessions.setDisplayName(ctx, userId, body);
  }
}
