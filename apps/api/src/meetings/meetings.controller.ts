import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  BookableMeetingSlotSchema,
  type BookMeeting,
  BookMeetingSchema,
  type CancelRequest,
  CancelRequestSchema,
  DateSchema,
  DayMeetingsSchema,
  idOf,
  MeetingDayResultSchema,
  MeetingDaySchema,
  type PublishMeetingDay,
  PublishMeetingDaySchema,
  type PublishMeetingSlot,
  PublishMeetingSlotSchema,
  type PublishRecurringSlots,
  PublishRecurringSlotsSchema,
  RecurringSlotsResultSchema,
  TeacherMeetingSlotSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { todayInItaly } from '../common/access';
import { addDays, dateRange } from '../common/dates';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { MeetingsService } from './meetings.service';

const optionalDatePipe = new ZodValidationPipe(DateSchema.optional());
const cancelPipe = new ZodValidationPipe(CancelRequestSchema);
const DEFAULT_DAYS = 30;

@ApiTags('meetings')
@Controller()
@UseGuards(SchoolContextGuard)
export class MeetingsController {
  constructor(private readonly meetings: MeetingsService) {}

  @Post('meeting-slots')
  publishSlot(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PublishMeetingSlotSchema)) body: PublishMeetingSlot,
  ) {
    return this.meetings.publishSlot(ctx, body);
  }

  /** Colloqui generali: an afternoon of blocks for every teacher of the classes. */
  @Post('meeting-days')
  @ApiOkResponse({ schema: openApiSchema(MeetingDayResultSchema) })
  publishMeetingDay(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PublishMeetingDaySchema)) body: PublishMeetingDay,
  ) {
    return this.meetings.publishMeetingDay(ctx, body);
  }

  /** The general meeting afternoons; by default from today for the next 120 days. */
  @Get('meeting-days')
  @ApiOkResponse({ schema: openApiSchema(z.array(MeetingDaySchema)) })
  meetingDays(
    @CurrentSchool() ctx: SchoolContext,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const start = from ?? todayInItaly();
    const range = dateRange(start, to ?? addDays(start, 120));
    return this.meetings.meetingDays(ctx, range.from, range.to);
  }

  /** A weekly reception hour in blocks until a date, skipping the days the school is closed. */
  @Post('meeting-slots/recurring')
  @ApiOkResponse({ schema: openApiSchema(RecurringSlotsResultSchema) })
  publishRecurring(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PublishRecurringSlotsSchema)) body: PublishRecurringSlots,
  ) {
    return this.meetings.publishRecurring(ctx, body);
  }

  /** The signed-in teacher's slots with their bookings; by default the next 30 days. */
  @Get('me/meeting-slots')
  @ApiOkResponse({ schema: openApiSchema(z.array(TeacherMeetingSlotSchema)) })
  mySlots(
    @CurrentSchool() ctx: SchoolContext,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = rangeFrom(from, to);
    return this.meetings.mySlots(ctx, range.from, range.to);
  }

  /** Slots a guardian can book for this student, with the teachers of the student's class. */
  @Get('students/:id/meeting-slots')
  @ApiOkResponse({ schema: openApiSchema(z.array(BookableMeetingSlotSchema)) })
  bookable(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = rangeFrom(from, to);
    return this.meetings.bookable(ctx, id, range.from, range.to);
  }

  @Post('meeting-slots/:id/cancel')
  cancelSlot(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('meetingSlot'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.meetings.cancelSlot(ctx, id, body);
  }

  @Post('meeting-bookings')
  book(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(BookMeetingSchema)) body: BookMeeting,
  ) {
    return this.meetings.book(ctx, body);
  }

  /** The meetings of a day, for the printable list with the signature column (HYB-10). */
  @Get('meeting-bookings')
  @ApiOkResponse({ schema: openApiSchema(DayMeetingsSchema) })
  dayMeetings(
    @CurrentSchool() ctx: SchoolContext,
    @Query('date', optionalDatePipe) date?: string,
    @Query('teacherId', new ZodValidationPipe(idOf('user').optional())) teacherId?: string,
  ) {
    return this.meetings.dayMeetings(ctx, date ?? todayInItaly(), teacherId);
  }

  /** «Colloquio avvenuto»: the teacher marks the meeting held (HYB-10). */
  @Post('meeting-bookings/:id/held')
  markHeld(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('meetingBooking'))) id: string,
  ) {
    return this.meetings.markHeld(ctx, id);
  }

  @Post('meeting-bookings/:id/cancel')
  cancelBooking(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('meetingBooking'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.meetings.cancelBooking(ctx, id, body);
  }
}

function rangeFrom(from: string | undefined, to: string | undefined) {
  const start = from ?? todayInItaly();
  return dateRange(start, to ?? addDays(start, DEFAULT_DAYS));
}
