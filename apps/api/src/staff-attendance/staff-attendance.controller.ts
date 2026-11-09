import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type ClockBatch,
  ClockBatchSchema,
  ClockImportResultSchema,
  type CloseStaffMonth,
  CloseStaffMonthSchema,
  type CreateStaffBadge,
  CreateStaffBadgeSchema,
  type CreateStaffClockIn,
  CreateStaffClockInSchema,
  type CreateStaffRestRequest,
  CreateStaffRestRequestSchema,
  type CreateStaffSchedule,
  CreateStaffScheduleSchema,
  type DecideStaffRestRequest,
  DecideStaffRestRequestSchema,
  type ImportClockFile,
  ImportClockFileSchema,
  idOf,
  MonthSchema,
  StaffAttendanceMonthSchema,
  StaffAttendanceOverviewSchema,
  StaffBadgeSchema,
  StaffClockInSchema,
  StaffRestRequestSchema,
  StaffScheduleSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StaffAttendanceService } from './staff-attendance.service';

const cancelBody = new ZodValidationPipe(CancelRequestSchema);
const userId = new ZodValidationPipe(idOf('user'));
const month = new ZodValidationPipe(MonthSchema);

/** Presenze del personale (PERS-13): timetable, badges, clock-ins, months, rest. */
@ApiTags('staff-attendance')
@Controller('staff-attendance')
@UseGuards(SchoolContextGuard)
export class StaffAttendanceController {
  constructor(private readonly attendance: StaffAttendanceService) {}

  /** The service timetable of a person: the office, or the person their own. */
  @Get('people/:userId/schedules')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffScheduleSchema)) })
  schedules(@CurrentSchool() ctx: SchoolContext, @Param('userId', userId) id: string) {
    return this.attendance.schedules(ctx, id);
  }

  @Post('schedules')
  createSchedule(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStaffScheduleSchema)) body: CreateStaffSchedule,
  ) {
    return this.attendance.createSchedule(ctx, body);
  }

  @Post('schedules/:id/cancel')
  cancelSchedule(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffSchedule'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.attendance.cancelSchedule(ctx, id, body);
  }

  @Get('badges')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffBadgeSchema)) })
  badges(@CurrentSchool() ctx: SchoolContext) {
    return this.attendance.badges(ctx);
  }

  @Post('badges')
  createBadge(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStaffBadgeSchema)) body: CreateStaffBadge,
  ) {
    return this.attendance.createBadge(ctx, body);
  }

  /** A badge handed back. */
  @Post('badges/:id/cancel')
  cancelBadge(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffBadge'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.attendance.cancelBadge(ctx, id, body);
  }

  /** Every clock-in of the month, the cancelled ones too. */
  @Get('people/:userId/clock-ins')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffClockInSchema)) })
  clockIns(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', userId) id: string,
    @Query('month', month) m: string,
  ) {
    return this.attendance.clockIns(ctx, id, m);
  }

  /** From the paper sheet, or a correction by hand with its reason. */
  @Post('clock-ins')
  createClockIn(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStaffClockInSchema)) body: CreateStaffClockIn,
  ) {
    return this.attendance.createClockIn(ctx, body);
  }

  /** The file of a badge reader, as text. */
  @Post('clock-ins/import')
  @ApiOkResponse({ schema: openApiSchema(ClockImportResultSchema) })
  importFile(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ImportClockFileSchema)) body: ImportClockFile,
  ) {
    return this.attendance.importFile(ctx, body);
  }

  /** Clock-ins pushed by the API of a reader. */
  @Post('clock-ins/batch')
  @ApiOkResponse({ schema: openApiSchema(ClockImportResultSchema) })
  importBatch(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ClockBatchSchema)) body: ClockBatch,
  ) {
    return this.attendance.importBatch(ctx, body);
  }

  @Post('clock-ins/:id/cancel')
  cancelClockIn(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffClockIn'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.attendance.cancelClockIn(ctx, id, body);
  }

  /** Everyone with a service timetable in the month, for the office. */
  @Get('months/:month')
  @ApiOkResponse({ schema: openApiSchema(StaffAttendanceOverviewSchema) })
  overview(@CurrentSchool() ctx: SchoolContext, @Param('month', month) m: string) {
    return this.attendance.overview(ctx, m);
  }

  /** A person's month: the office, or the person their own (riepilogo mensile). */
  @Get('months/:month/people/:userId')
  @ApiOkResponse({ schema: openApiSchema(StaffAttendanceMonthSchema) })
  month(
    @CurrentSchool() ctx: SchoolContext,
    @Param('month', month) m: string,
    @Param('userId', userId) id: string,
  ) {
    return this.attendance.month(ctx, id, m);
  }

  /** Closes a month into the hour bank. */
  @Post('closings')
  close(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CloseStaffMonthSchema)) body: CloseStaffMonth,
  ) {
    return this.attendance.close(ctx, body);
  }

  /** Reopens a month: the closing and its movements of the hour bank are cancelled. */
  @Post('closings/:id/cancel')
  reopen(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAttendanceClosing'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.attendance.cancelClosing(ctx, id, body);
  }

  @Get('rest-requests/mine')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRestRequestSchema)) })
  myRest(@CurrentSchool() ctx: SchoolContext) {
    return this.attendance.myRestRequests(ctx);
  }

  @Get('rest-requests/to-decide')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRestRequestSchema)) })
  restToDecide(@CurrentSchool() ctx: SchoolContext) {
    return this.attendance.restRequestsToDecide(ctx);
  }

  /** Rest (riposo compensativo) from the overtime credit, asked at the personnel desk. */
  @Post('rest-requests')
  requestRest(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStaffRestRequestSchema)) body: CreateStaffRestRequest,
  ) {
    return this.attendance.requestRest(ctx, body);
  }

  @Post('rest-requests/:id/decide')
  decideRest(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffRestRequest'))) id: string,
    @Body(new ZodValidationPipe(DecideStaffRestRequestSchema)) body: DecideStaffRestRequest,
  ) {
    return this.attendance.decideRest(ctx, id, body);
  }

  @Post('rest-requests/:id/withdraw')
  withdrawRest(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffRestRequest'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.attendance.withdrawRest(ctx, id, body);
  }
}
