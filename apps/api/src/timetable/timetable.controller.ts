import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ClassTimetableSchema,
  type CreateTimetableEntry,
  CreateTimetableEntrySchema,
  DateSchema,
  type EndTimetableEntry,
  EndTimetableEntrySchema,
  idOf,
} from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TimetableService } from './timetable.service';

@ApiTags('timetable')
@Controller()
@UseGuards(SchoolContextGuard)
export class TimetableController {
  constructor(private readonly timetable: TimetableService) {}

  @Post('timetable-entries')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateTimetableEntrySchema)) body: CreateTimetableEntry,
  ) {
    return this.timetable.create(ctx, body);
  }

  @Post('timetable-entries/:id/end')
  end(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableEntry'))) id: string,
    @Body(new ZodValidationPipe(EndTimetableEntrySchema)) body: EndTimetableEntry,
  ) {
    return this.timetable.end(ctx, id, body);
  }

  /** The timetable valid on `on` (default today) and the annual minutes it gives. */
  @Get('classes/:id/timetable')
  @ApiOkResponse({ schema: openApiSchema(ClassTimetableSchema) })
  classTimetable(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('on', new ZodValidationPipe(DateSchema.optional())) on?: string,
  ) {
    return this.timetable.classTimetable(ctx, id, on ?? todayInItaly());
  }
}
