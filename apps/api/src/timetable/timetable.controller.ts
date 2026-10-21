import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ClassTimetableSchema,
  type CreateSlotTime,
  CreateSlotTimeSchema,
  type CreateTimetableEntry,
  CreateTimetableEntrySchema,
  DateSchema,
  type EndTimetableEntry,
  EndTimetableEntrySchema,
  idOf,
  MyTimetableSchema,
  SlotTimeSchema,
  type TimetableImport,
  TimetableImportPreviewSchema,
  TimetableImportResultSchema,
  TimetableImportSchema,
} from '@registro/contracts';
import { z } from 'zod';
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

  @Post('slot-times')
  createSlotTime(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateSlotTimeSchema)) body: CreateSlotTime,
  ) {
    return this.timetable.createSlotTime(ctx, body);
  }

  @Post('slot-times/:id/end')
  endSlotTime(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('slotTime'))) id: string,
    @Body(new ZodValidationPipe(EndTimetableEntrySchema)) body: EndTimetableEntry,
  ) {
    return this.timetable.endSlotTime(ctx, id, body);
  }

  /** The bell schedule (orario delle ore) valid on `on`, default today. */
  @Get('slot-times')
  @ApiOkResponse({ schema: openApiSchema(z.array(SlotTimeSchema)) })
  slotTimes(
    @CurrentSchool() ctx: SchoolContext,
    @Query('on', new ZodValidationPipe(DateSchema.optional())) on?: string,
    @Query('campusId', new ZodValidationPipe(idOf('campus').optional())) campusId?: string,
  ) {
    return this.timetable.slotTimesOn(ctx, on ?? todayInItaly(), campusId);
  }

  /** What a timetable file would do, row by row, before applying it. */
  @Post('timetable-imports/preview')
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchema(TimetableImportPreviewSchema) })
  importPreview(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TimetableImportSchema)) body: TimetableImport,
  ) {
    return this.timetable.importPreview(ctx, body);
  }

  /** Applies a timetable file, all or nothing. */
  @Post('timetable-imports')
  @ApiOkResponse({ schema: openApiSchema(TimetableImportResultSchema) })
  importApply(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TimetableImportSchema)) body: TimetableImport,
  ) {
    return this.timetable.importApply(ctx, body);
  }

  /** The teacher's own week across their classes, valid on `on` (default today). */
  @Get('me/timetable')
  @ApiOkResponse({ schema: openApiSchema(MyTimetableSchema) })
  myTimetable(
    @CurrentSchool() ctx: SchoolContext,
    @Query('on', new ZodValidationPipe(DateSchema.optional())) on?: string,
  ) {
    return this.timetable.myTimetable(ctx, on ?? todayInItaly());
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
