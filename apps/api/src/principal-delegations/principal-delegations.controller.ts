import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CreatedResponseSchema,
  type GivePrincipalDelegation,
  GivePrincipalDelegationSchema,
  idOf,
  PrincipalDelegationSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PrincipalDelegationsService } from './principal-delegations.service';

const delegationId = new ZodValidationPipe(idOf('principalDelegation'));

/** The principal's dated delegations (PERS-5): given and revoked by the principal only. */
@ApiTags('principal-delegations')
@Controller('principal-delegations')
@UseGuards(SchoolContextGuard)
export class PrincipalDelegationsController {
  constructor(private readonly delegations: PrincipalDelegationsService) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(PrincipalDelegationSchema)) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.delegations.list(ctx);
  }

  @Post()
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  give(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(GivePrincipalDelegationSchema)) body: GivePrincipalDelegation,
  ) {
    return this.delegations.give(ctx, body);
  }

  /** Revokes the delegation, with the reason: what the delegate decided stays. */
  @Post(':id/cancel')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  revoke(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', delegationId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.delegations.revoke(ctx, id, body);
  }
}
