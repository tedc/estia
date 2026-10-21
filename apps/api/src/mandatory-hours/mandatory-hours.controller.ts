import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateExtracurricularActivity,
  CreateExtracurricularActivitySchema,
  type CreatePctoActivity,
  CreatePctoActivitySchema,
  idOf,
  MandatoryHoursSchema,
  PctoOverviewSchema,
  StudentPctoSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { MandatoryHoursService } from './mandatory-hours.service';

@ApiTags('mandatory-hours')
@Controller()
@UseGuards(SchoolContextGuard)
export class MandatoryHoursController {
  constructor(private readonly hours: MandatoryHoursService) {}

  /** Educazione civica and orientation hours of a class: done, required, by teacher. */
  @Get('classes/:id/mandatory-hours')
  @ApiOkResponse({ schema: openApiSchema(MandatoryHoursSchema) })
  forClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.hours.forClass(ctx, id);
  }

  @Post('pcto-activities')
  createPcto(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreatePctoActivitySchema)) body: CreatePctoActivity,
  ) {
    return this.hours.createPcto(ctx, body);
  }

  @Post('pcto-activities/:id/cancel')
  cancelPcto(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('pctoActivity'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.hours.cancelPcto(ctx, id, body);
  }

  /** An activity of the class outside the timetable (orientation in years I and II). */
  @Post('classes/:id/extracurricular-activities')
  addExtracurricular(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Body(new ZodValidationPipe(CreateExtracurricularActivitySchema))
    body: CreateExtracurricularActivity,
  ) {
    return this.hours.addExtracurricular(ctx, id, body);
  }

  @Post('extracurricular-activities/:id/cancel')
  cancelExtracurricular(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('extracurricularActivity'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.hours.cancelExtracurricular(ctx, id, body);
  }

  /** PCTO hours of every class and student of a year (default: the current one). */
  @Get('pcto-overview')
  @ApiOkResponse({ schema: openApiSchema(PctoOverviewSchema) })
  overview(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear').optional()))
    schoolYearId?: string,
  ) {
    return this.hours.overview(ctx, schoolYearId);
  }

  @Get('students/:id/pcto')
  @ApiOkResponse({ schema: openApiSchema(StudentPctoSchema) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.hours.forStudent(ctx, id);
  }
}
