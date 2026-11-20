import { Controller, Get, Inject, Param, Post, Req } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { type Invitation, InvitationSchema, idOf } from '@registro/contracts';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Auth } from '../auth/auth';
import { openApiSchema } from '../common/openapi-schema';
import { AUTH } from '../common/tokens';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { requireSession } from '../school-context/session';
import { InvitationsService } from './invitations';

const membershipIdPipe = new ZodValidationPipe(idOf('membership'));

/**
 * The roles schools offered to the signed-in person (SEC-8), before a school is chosen: no
 * `X-School-Id`, a role waiting for consent is not a role yet.
 */
@ApiTags('me')
@Controller('me/invitations')
export class InvitationsController {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly invitations: InvitationsService,
  ) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(InvitationSchema)) })
  async list(@Req() request: FastifyRequest): Promise<Invitation[]> {
    return this.invitations.list(await requireSession(this.auth, request));
  }

  @Post(':id/accept')
  async accept(@Req() request: FastifyRequest, @Param('id', membershipIdPipe) id: string) {
    return this.invitations.answer(await requireSession(this.auth, request), id, 'accept');
  }

  @Post(':id/decline')
  async decline(@Req() request: FastifyRequest, @Param('id', membershipIdPipe) id: string) {
    return this.invitations.answer(await requireSession(this.auth, request), id, 'decline');
  }
}
