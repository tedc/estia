import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AnticipateCover,
  AnticipateCoverSchema,
  type AssignCover,
  AssignCoverSchema,
  AvailabilityListSchema,
  type CancelRequest,
  CancelRequestSchema,
  CoverDashboardSchema,
  type CreateAvailability,
  CreateAvailabilitySchema,
  type CreateHourBankEntry,
  CreateHourBankEntrySchema,
  type CreateStaffAbsence,
  CreateStaffAbsenceSchema,
  DateSchema,
  HourBankSchema,
  idOf,
  type ResolveCover,
  ResolveCoverSchema,
  StaffAbsenceSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { todayInItaly } from '../common/access';
import { dateRange } from '../common/dates';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CoverService } from './cover.service';

const optionalDate = new ZodValidationPipe(DateSchema.optional());
const cancelBody = new ZodValidationPipe(CancelRequestSchema);

@ApiTags('cover')
@Controller()
@UseGuards(SchoolContextGuard)
export class CoverController {
  constructor(private readonly cover: CoverService) {}

  @Post('staff-absences')
  createAbsence(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStaffAbsenceSchema)) body: CreateStaffAbsence,
  ) {
    return this.cover.createAbsence(ctx, body);
  }

  @Get('staff-absences')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffAbsenceSchema)) })
  absences(
    @CurrentSchool() ctx: SchoolContext,
    @Query('from', optionalDate) from?: string,
    @Query('to', optionalDate) to?: string,
  ) {
    const range = dateRange(from, to);
    return this.cover.absences(ctx, range.from, range.to);
  }

  @Post('staff-absences/:id/cancel')
  cancelAbsence(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAbsence'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.cover.cancelAbsence(ctx, id, body);
  }

  /** An «ora a disposizione» of a teacher. */
  @Post('staff-availability')
  createAvailability(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateAvailabilitySchema)) body: CreateAvailability,
  ) {
    return this.cover.createAvailability(ctx, body);
  }

  @Post('staff-availability/:id/cancel')
  cancelAvailability(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAvailability'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.cover.cancelAvailability(ctx, id, body);
  }

  @Post('hour-bank-entries')
  createBankEntry(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateHourBankEntrySchema)) body: CreateHourBankEntry,
  ) {
    return this.cover.createBankEntry(ctx, body);
  }

  @Post('hour-bank-entries/:id/cancel')
  cancelBankEntry(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('hourBankEntry'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.cover.cancelBankEntry(ctx, id, body);
  }

  @Get('teachers/:id/hour-bank')
  @ApiOkResponse({ schema: openApiSchema(HourBankSchema) })
  hourBank(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('user'))) id: string,
  ) {
    return this.cover.hourBank(ctx, id);
  }

  /** The vice-presidenza dashboard: uncovered hours of `date` (today) and who can take them. */
  @Get('cover/dashboard')
  @ApiOkResponse({ schema: openApiSchema(CoverDashboardSchema) })
  dashboard(
    @CurrentSchool() ctx: SchoolContext,
    @Query('date', optionalDate) date?: string,
    @Query('campusId', new ZodValidationPipe(idOf('campus').optional())) campusId?: string,
  ) {
    return this.cover.dashboard(ctx, date ?? todayInItaly(), campusId);
  }

  /** The hours at disposal in force on a date (by default today), with what they are for. */
  @Get('staff-availability')
  @ApiOkResponse({ schema: openApiSchema(AvailabilityListSchema) })
  availability(@CurrentSchool() ctx: SchoolContext, @Query('on', optionalDate) on?: string) {
    return this.cover.availability(ctx, on ?? todayInItaly());
  }

  @Post('cover/assign')
  assign(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AssignCoverSchema)) body: AssignCover,
  ) {
    return this.cover.assign(ctx, body);
  }

  /** The teacher of the class's last hour does it now; the class leaves earlier (SUB-6). */
  @Post('cover/anticipate')
  anticipate(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AnticipateCoverSchema)) body: AnticipateCover,
  ) {
    return this.cover.anticipate(ctx, body);
  }

  /** The hour without a substitute: the class enters later or leaves earlier (SUB-6). */
  @Post('cover/resolve')
  resolve(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ResolveCoverSchema)) body: ResolveCover,
  ) {
    return this.cover.resolve(ctx, body);
  }
}
