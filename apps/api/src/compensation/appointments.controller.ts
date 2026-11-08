import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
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
  type PayReports,
  PayReportsSchema,
  PayrollSchema,
  type ReviewReport,
  ReviewReportSchema,
  type SubmitReport,
  SubmitReportSchema,
  SuggestedReportSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { AppointmentsService } from './appointments.service';
import { payrollCsv, ReportsService } from './reports.service';

@ApiTags('compensation')
@Controller('appointments')
@UseGuards(SchoolContextGuard)
export class AppointmentsController {
  constructor(
    private readonly appointments: AppointmentsService,
    private readonly reports: ReportsService,
  ) {}

  /**
   * The report the register proposes (COMP-4): hours and dates of what it knows the person did,
   * of the kinds the line pays. To correct before sending it with `POST :id/report`.
   */
  @Get(':id/suggested-report')
  @ApiOkResponse({ schema: openApiSchema(SuggestedReportSchema) })
  suggestedReport(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAppointment'))) id: string,
  ) {
    return this.reports.suggested(ctx, id);
  }

  /** The report of the activities done (rendiconto), by the person appointed. */
  @Post(':id/report')
  report(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAppointment'))) id: string,
    @Body(new ZodValidationPipe(SubmitReportSchema)) body: SubmitReport,
  ) {
    return this.reports.submit(ctx, id, body);
  }

  @Post('reports/:id/withdraw')
  withdrawReport(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('appointmentReport'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.reports.withdraw(ctx, id, body);
  }

  /** The principal approves an amount up to what is due, or rejects with a note. */
  @Post('reports/:id/review')
  reviewReport(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('appointmentReport'))) id: string,
    @Body(new ZodValidationPipe(ReviewReportSchema)) body: ReviewReport,
  ) {
    return this.reports.review(ctx, id, body);
  }

  /** The DSGA records the payment of approved reports. */
  @Post('reports/pay')
  pay(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PayReportsSchema)) body: PayReports,
  ) {
    return this.reports.pay(ctx, body);
  }

  /** The settlement of the year by person and line, for the payroll. */
  @Get('payroll')
  @ApiOkResponse({ schema: openApiSchema(PayrollSchema) })
  payroll(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.reports.payroll(ctx, schoolYearId);
  }

  @Get('payroll.csv')
  async payrollCsv(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
    @Res() reply: FastifyReply,
  ) {
    const csv = payrollCsv(await this.reports.payroll(ctx, schoolYearId));
    await reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', 'attachment; filename="liquidazione.csv"')
      .header('cache-control', 'private, no-store')
      .send(csv);
  }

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
