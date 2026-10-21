import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type DecideStaffRequest,
  DecideStaffRequestSchema,
  idOf,
  StaffRequestDecisionSchema,
  StaffRequestSchema,
  type SubmitStaffRequest,
  SubmitStaffRequestSchema,
  SubmittedStaffRequestSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StaffRequestsService } from './staff-requests.service';

const requestId = new ZodValidationPipe(idOf('staffRequest'));

@ApiTags('staff-requests')
@Controller('staff-requests')
@UseGuards(SchoolContextGuard)
export class StaffRequestsController {
  constructor(private readonly requests: StaffRequestsService) {}

  /** Ferie, permits, leaves, an illness notice or a strike: protocolled when submitted. */
  @Post()
  @ApiOkResponse({ schema: openApiSchema(SubmittedStaffRequestSchema) })
  submit(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SubmitStaffRequestSchema)) body: SubmitStaffRequest,
  ) {
    return this.requests.submit(ctx, body);
  }

  @Get('mine')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRequestSchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.requests.mine(ctx);
  }

  /** The pending requests of the principal (teachers, DSGA) or of the DSGA (ATA personnel). */
  @Get('to-decide')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRequestSchema)) })
  toDecide(@CurrentSchool() ctx: SchoolContext) {
    return this.requests.toDecide(ctx);
  }

  @Post(':id/decide')
  @ApiOkResponse({ schema: openApiSchema(StaffRequestDecisionSchema) })
  decide(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(DecideStaffRequestSchema)) body: DecideStaffRequest,
  ) {
    return this.requests.decide(ctx, id, body);
  }

  @Post(':id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.requests.withdraw(ctx, id, body);
  }
}
