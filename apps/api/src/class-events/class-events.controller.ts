import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  ClassEventSchema,
  type CreateClassEvent,
  CreateClassEventSchema,
  type CreateClassExitPaperVisto,
  CreateClassExitPaperVistoSchema,
  DateSchema,
  ExitClearanceSchema,
  idOf,
} from '@registro/contracts';
import { z } from 'zod';
import { todayInItaly } from '../common/access';
import { dateRange } from '../common/dates';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ClassEventsService } from './class-events.service';

const optionalDatePipe = new ZodValidationPipe(DateSchema.optional());

@ApiTags('class-events')
@Controller()
@UseGuards(SchoolContextGuard)
export class ClassEventsController {
  constructor(private readonly classEvents: ClassEventsService) {}

  @Post('class-events')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateClassEventSchema)) body: CreateClassEvent,
  ) {
    return this.classEvents.create(ctx, body);
  }

  @Post('class-events/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classEvent'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.classEvents.cancel(ctx, id, body);
  }

  /** Annotations of a class; by default today. */
  @Get('classes/:id/class-events')
  @ApiOkResponse({ schema: openApiSchema(z.array(ClassEventSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = dateRange(from, to);
    return this.classEvents.list(ctx, id, range.from, range.to);
  }

  /**
   * Who may leave when the class leaves early that day (SUB-10), by default today: every student
   * with `may_leave` or `must_stay` and why. The early exit that holds is in the answer.
   */
  @Get('classes/:id/early-exit-clearance')
  @ApiOkResponse({ schema: openApiSchema(ExitClearanceSchema) })
  clearance(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('date', optionalDatePipe) date?: string,
  ) {
    return this.classEvents.clearance(ctx, id, date ?? todayInItaly());
  }

  /** «Visto sul diario» of a minor for the class's early exit (SUB-10), a paper act. */
  @Post('class-events/:id/paper-vistos')
  recordPaperVisto(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classEvent'))) id: string,
    @Body(new ZodValidationPipe(CreateClassExitPaperVistoSchema)) body: CreateClassExitPaperVisto,
  ) {
    return this.classEvents.recordPaperVisto(ctx, id, body.studentId);
  }

  @Post('class-events/:id/paper-vistos/:studentId/cancel')
  cancelPaperVisto(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classEvent'))) id: string,
    @Param('studentId', new ZodValidationPipe(idOf('student'))) studentId: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.classEvents.cancelPaperVisto(ctx, id, studentId, body);
  }
}
