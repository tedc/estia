import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateEvacuationRollCall,
  CreateEvacuationRollCallSchema,
  DateSchema,
  EvacuationRollCallSchema,
  EvacuationSummarySchema,
  idOf,
} from '@registro/contracts';
import { z } from 'zod';
import { todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { RollCallsService } from './roll-calls.service';

const classIdPipe = new ZodValidationPipe(idOf('classGroup'));

/** The roll call at the assembly point of an evacuation, saved and summed up (HYB-11). */
@ApiTags('safety')
@Controller()
@UseGuards(SchoolContextGuard)
export class RollCallsController {
  constructor(private readonly rollCalls: RollCallsService) {}

  @Post('classes/:id/evacuation-roll-calls')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Body(new ZodValidationPipe(CreateEvacuationRollCallSchema)) body: CreateEvacuationRollCall,
  ) {
    return this.rollCalls.create(ctx, id, body);
  }

  /** The roll calls of a class from `from` to `to` (both today when absent). */
  @Get('classes/:id/evacuation-roll-calls')
  @ApiOkResponse({ schema: openApiSchema(z.array(EvacuationRollCallSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Query('from', new ZodValidationPipe(DateSchema.optional())) from?: string,
    @Query('to', new ZodValidationPipe(DateSchema.optional())) to?: string,
  ) {
    const today = todayInItaly();
    return this.rollCalls.list(ctx, id, from ?? to ?? today, to ?? from ?? today);
  }

  @Post('evacuation-roll-calls/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('evacuationRollCall'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.rollCalls.cancel(ctx, id, body);
  }

  /** The year's evacuations by class, for the presidenza. */
  @Get('evacuation-summary')
  @ApiOkResponse({ schema: openApiSchema(EvacuationSummarySchema) })
  summary(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.rollCalls.summary(ctx, schoolYearId);
  }
}
