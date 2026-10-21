import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateOutOfClass,
  CreateOutOfClassSchema,
  DateSchema,
  idOf,
  OutOfClassSchema,
  RollCallSchema,
  StudyGroupRollCallSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { todayInItaly } from '../common/access';
import { dateRange } from '../common/dates';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PresenceService } from './presence.service';

const classIdPipe = new ZodValidationPipe(idOf('classGroup'));
const optionalDatePipe = new ZodValidationPipe(DateSchema.optional());
const slotPipe = new ZodValidationPipe(z.coerce.number().int().min(1).max(12));

@ApiTags('presence')
@Controller()
@UseGuards(SchoolContextGuard)
export class PresenceController {
  constructor(private readonly presence: PresenceService) {}

  @Post('out-of-class')
  createOutOfClass(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateOutOfClassSchema)) body: CreateOutOfClass,
  ) {
    return this.presence.createOutOfClass(ctx, body);
  }

  @Post('out-of-class/:id/cancel')
  cancelOutOfClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('outOfClass'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.presence.cancelOutOfClass(ctx, id, body);
  }

  @Get('classes/:id/out-of-class')
  @ApiOkResponse({ schema: openApiSchema(z.array(OutOfClassSchema)) })
  listOutOfClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = dateRange(from, to);
    return this.presence.listOutOfClass(ctx, id, range.from, range.to);
  }

  /** Every student of the class in one hour (`slot`) of `date` (default today). */
  @Get('classes/:id/roll-call')
  @ApiOkResponse({ schema: openApiSchema(RollCallSchema) })
  rollCall(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Query('slot', slotPipe) slot: number,
    @Query('date', optionalDatePipe) date?: string,
  ) {
    return this.presence.rollCall(ctx, id, date ?? todayInItaly(), slot);
  }

  /** The members of a study group in one hour: the alternative activity, a language group. */
  @Get('study-groups/:id/roll-call')
  @ApiOkResponse({ schema: openApiSchema(StudyGroupRollCallSchema) })
  groupRollCall(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('studyGroup'))) id: string,
    @Query('slot', slotPipe) slot: number,
    @Query('date', optionalDatePipe) date?: string,
  ) {
    return this.presence.groupRollCall(ctx, id, date ?? todayInItaly(), slot);
  }
}
