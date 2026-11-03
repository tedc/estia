import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AppointmentSchema,
  type CancelRequest,
  CancelRequestSchema,
  type DeclineAppointment,
  DeclineAppointmentSchema,
  type IssueAppointments,
  IssueAppointmentsSchema,
  IssuedAppointmentsSchema,
  idOf,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { AppointmentsService } from './appointments.service';

@ApiTags('compensation')
@Controller('appointments')
@UseGuards(SchoolContextGuard)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  /** Appointments of the principal on a line of the budget, one per person, protocolled. */
  @Post()
  @ApiOkResponse({ schema: openApiSchema(IssuedAppointmentsSchema) })
  issue(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(IssueAppointmentsSchema)) body: IssueAppointments,
  ) {
    return this.appointments.issue(ctx, body);
  }

  /** Every appointment of a school year, for the principal and the DSGA. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(AppointmentSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.appointments.list(ctx, schoolYearId);
  }

  /** The appointments of the person signed in. */
  @Get('mine')
  @ApiOkResponse({ schema: openApiSchema(z.array(AppointmentSchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.appointments.mine(ctx);
  }

  @Post(':id/accept')
  accept(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAppointment'))) id: string,
  ) {
    return this.appointments.accept(ctx, id);
  }

  @Post(':id/decline')
  decline(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAppointment'))) id: string,
    @Body(new ZodValidationPipe(DeclineAppointmentSchema)) body: DeclineAppointment,
  ) {
    return this.appointments.decline(ctx, id, body);
  }

  @Post(':id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAppointment'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.appointments.cancel(ctx, id, body);
  }
}
