import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CalendarSettings,
  CalendarSettingsSchema,
  type CancelRequest,
  CancelRequestSchema,
  ClassCalendarSchema,
  type CreateCalendarClosure,
  CreateCalendarClosureSchema,
  type CreateCalendarExtraDay,
  CreateCalendarExtraDaySchema,
  DateSchema,
  idOf,
  type LessonDates,
  LessonDatesSchema,
  SchoolCalendarSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CalendarService } from './calendar.service';

const optionalDate = new ZodValidationPipe(DateSchema.optional());

@ApiTags('calendar')
@Controller()
@UseGuards(SchoolContextGuard)
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  /** Lesson weekdays and the basis of the monte ore: the presidenza. */
  @Post('school/calendar-settings')
  updateSettings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CalendarSettingsSchema)) body: CalendarSettings,
  ) {
    return this.calendar.updateSettings(ctx, body);
  }

  /** A day with lessons although not a lesson weekday (a recovery Saturday). */
  @Post('calendar-extra-days')
  createExtraDay(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateCalendarExtraDaySchema)) body: CreateCalendarExtraDay,
  ) {
    return this.calendar.createExtraDay(ctx, body);
  }

  @Post('calendar-extra-days/:id/cancel')
  cancelExtraDay(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('calendarExtraDay'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.calendar.cancelExtraDay(ctx, id, body);
  }

  /** First and last day of lessons of the year (regional calendar). */
  @Post('school-years/:id/lesson-dates')
  setLessonDates(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('schoolYear'))) id: string,
    @Body(new ZodValidationPipe(LessonDatesSchema)) body: LessonDates,
  ) {
    return this.calendar.setLessonDates(ctx, id, body);
  }

  @Get('school-years/:id/calendar')
  @ApiOkResponse({ schema: openApiSchema(SchoolCalendarSchema) })
  schoolCalendar(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('schoolYear'))) id: string,
  ) {
    return this.calendar.schoolCalendar(ctx, id);
  }

  @Post('calendar-closures')
  createClosure(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateCalendarClosureSchema)) body: CreateCalendarClosure,
  ) {
    return this.calendar.createClosure(ctx, body);
  }

  @Post('calendar-closures/:id/cancel')
  cancelClosure(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('calendarClosure'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.calendar.cancelClosure(ctx, id, body);
  }

  /** Day by day: lesson day or why not (default: the lesson period of the year). */
  @Get('classes/:id/calendar')
  @ApiOkResponse({ schema: openApiSchema(ClassCalendarSchema) })
  classCalendar(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('from', optionalDate) from?: string,
    @Query('to', optionalDate) to?: string,
  ) {
    return this.calendar.classCalendar(ctx, id, from, to);
  }
}
