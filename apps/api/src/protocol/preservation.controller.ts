import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  DuePreservationSchema,
  idOf,
  type PreservationListQuery,
  PreservationListQuerySchema,
  PreservationSchema,
  type RetryPreservation,
  RetryPreservationSchema,
  type SendPreservation,
  SendPreservationSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PreservationService } from './preservation.service';

/** The daily register of protocol sent to preservation (PROT-1). */
@ApiTags('protocol')
@Controller('protocol/preservations')
@UseGuards(SchoolContextGuard)
export class PreservationController {
  constructor(private readonly preservations: PreservationService) {}

  /** Sends the register of a past day, or records a delivery made by hand (`packageId`). */
  @Post()
  @ApiCreatedResponse({ schema: openApiSchema(PreservationSchema) })
  send(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SendPreservationSchema)) body: SendPreservation,
  ) {
    return this.preservations.send(ctx, body);
  }

  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(PreservationSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(PreservationListQuerySchema)) query: PreservationListQuery,
  ) {
    return this.preservations.list(ctx, query);
  }

  /** The past days of the range still to be sent, with their deadline. */
  @Get('due')
  @ApiOkResponse({ schema: openApiSchema(z.array(DuePreservationSchema)) })
  due(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(PreservationListQuerySchema)) query: PreservationListQuery,
  ) {
    return this.preservations.due(ctx, query);
  }

  /** Sends again a failed delivery, or records that the office delivered it by hand. */
  @Post(':id/retry')
  @ApiCreatedResponse({ schema: openApiSchema(PreservationSchema) })
  retry(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('protocolPreservation'))) id: string,
    @Body(new ZodValidationPipe(RetryPreservationSchema)) body: RetryPreservation,
  ) {
    return this.preservations.retry(ctx, id, body);
  }
}
