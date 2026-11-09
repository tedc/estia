import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CreatedResponseSchema,
  type DecideStaffRequest,
  DecideStaffRequestSchema,
  idOf,
  type LeaveBalanceQuery,
  LeaveBalanceQuerySchema,
  LeaveBalanceSchema,
  type RecordPaperDecision,
  RecordPaperDecisionSchema,
  type RecordPaperStaffRequest,
  RecordPaperStaffRequestSchema,
  type RecordStaffContract,
  RecordStaffContractSchema,
  StaffDecreeIssuedSchema,
  StaffRequestDecisionSchema,
  StaffRequestSchema,
  type SubmitStaffRequest,
  SubmitStaffRequestSchema,
  SubmittedStaffRequestSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StaffRequestsService } from './staff-requests.service';

const requestId = new ZodValidationPipe(idOf('staffRequest'));

@ApiTags('staff-requests')
@Controller('staff-requests')
@UseGuards(SchoolContextGuard)
export class StaffRequestsController {
  constructor(private readonly requests: StaffRequestsService) {}

  /** Ferie, permits, leaves, an illness notice or a strike: protocolled when submitted. */
  @Post()
  @ApiOkResponse({ schema: openApiSchema(SubmittedStaffRequestSchema) })
  submit(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SubmitStaffRequestSchema)) body: SubmitStaffRequest,
  ) {
    return this.requests.submit(ctx, body);
  }

  /** A request handed in on the paper form, recorded by the office for the applicant (HYB-9). */
  @Post('paper')
  @ApiOkResponse({ schema: openApiSchema(SubmittedStaffRequestSchema) })
  recordPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RecordPaperStaffRequestSchema)) body: RecordPaperStaffRequest,
  ) {
    return this.requests.recordPaper(ctx, body);
  }

  /** The requests recorded from paper, for who handles personnel matters (HYB-9). */
  @Get('paper')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRequestSchema)) })
  onPaper(@CurrentSchool() ctx: SchoolContext) {
    return this.requests.onPaper(ctx);
  }

  @Get('mine')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRequestSchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.requests.mine(ctx);
  }

  /** Ferie, personal days and short permits still available (one's own, or anyone's for the office). */
  @Get('balance')
  @ApiOkResponse({ schema: openApiSchema(LeaveBalanceSchema) })
  balance(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(LeaveBalanceQuerySchema)) query: LeaveBalanceQuery,
  ) {
    return this.requests.balance(ctx, query);
  }

  /** Seniority, weekly hours and part time of a person, from a date: their leave limits. */
  @Post('contracts')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  recordContract(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RecordStaffContractSchema)) body: RecordStaffContract,
  ) {
    return this.requests.recordContract(ctx, body);
  }

  /** The pending requests of the principal (teachers, DSGA) or of the DSGA (ATA personnel). */
  @Get('to-decide')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRequestSchema)) })
  toDecide(@CurrentSchool() ctx: SchoolContext) {
    return this.requests.toDecide(ctx);
  }

  /** The approved and recorded absences still without a decree (PERS-12), for the office. */
  @Get('decrees/to-issue')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffRequestSchema)) })
  decreesToIssue(@CurrentSchool() ctx: SchoolContext) {
    return this.requests.decreesToIssue(ctx);
  }

  /** The decree of an absence: a PDF protocolled outgoing and filed in the personal file. */
  @Post(':id/decree')
  @ApiOkResponse({ schema: openApiSchema(StaffDecreeIssuedSchema) })
  issueDecree(@CurrentSchool() ctx: SchoolContext, @Param('id', requestId) id: string) {
    return this.requests.issueDecree(ctx, id);
  }

  /** The PDF of the decree, for the applicant and who handles personnel matters. */
  @Get(':id/decree/pdf')
  @ApiProduces('application/pdf')
  async decreePdf(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const body = await this.requests.decreePdf(ctx, id);
    void reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', 'attachment; filename="decreto.pdf"')
      .header('cache-control', 'no-store');
    return body;
  }

  @Post(':id/decide')
  @ApiOkResponse({ schema: openApiSchema(StaffRequestDecisionSchema) })
  decide(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(DecideStaffRequestSchema)) body: DecideStaffRequest,
  ) {
    return this.requests.decide(ctx, id, body);
  }

  /** A decision written on the paper form, recorded by the office with who decided and when. */
  @Post(':id/paper-decision')
  @ApiOkResponse({ schema: openApiSchema(StaffRequestDecisionSchema) })
  recordPaperDecision(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(RecordPaperDecisionSchema)) body: RecordPaperDecision,
  ) {
    return this.requests.recordPaperDecision(ctx, id, body);
  }

  /** The office cancels a paper request it recorded, while pending, with a reason (HYB-9). */
  @Post(':id/cancel-paper')
  cancelPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.requests.cancelPaper(ctx, id, body);
  }

  @Post(':id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.requests.withdraw(ctx, id, body);
  }
}
