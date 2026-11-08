import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateTextbookAid,
  CreateTextbookAidSchema,
  type CreateTextbookCopy,
  CreateTextbookCopySchema,
  type CreateTextbookLoan,
  type CreateTextbookLoanRequest,
  CreateTextbookLoanRequestSchema,
  CreateTextbookLoanSchema,
  type DecideTextbookLoanRequest,
  DecideTextbookLoanRequestSchema,
  idOf,
  type ReturnTextbookLoan,
  ReturnTextbookLoanSchema,
  StudentTextbookLoansSchema,
  TextbookAidSchema,
  TextbookCopySchema,
  TextbookLoanRequestSchema,
  TextbookLoanSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TextbookLoansService } from './textbook-loans.service';

const yearId = new ZodValidationPipe(idOf('schoolYear'));

/** Books lent by the school (comodato d'uso), the requests of the families and the aids. */
@ApiTags('textbooks')
@Controller()
@UseGuards(SchoolContextGuard)
export class TextbookLoansController {
  constructor(private readonly loans: TextbookLoansService) {}

  @Post('textbook-copies')
  createCopy(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateTextbookCopySchema)) body: CreateTextbookCopy,
  ) {
    return this.loans.createCopy(ctx, body);
  }

  @Get('textbook-copies')
  @ApiOkResponse({ schema: openApiSchema(z.array(TextbookCopySchema)) })
  copies(@CurrentSchool() ctx: SchoolContext) {
    return this.loans.copies(ctx);
  }

  @Post('textbook-copies/:id/retire')
  retireCopy(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('textbookCopy'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.loans.retireCopy(ctx, id, body);
  }

  @Post('textbook-loan-requests')
  createRequest(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateTextbookLoanRequestSchema)) body: CreateTextbookLoanRequest,
  ) {
    return this.loans.createRequest(ctx, body);
  }

  /** The requests of a year ranked by the school's criteria. */
  @Get('textbook-loan-requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(TextbookLoanRequestSchema)) })
  requests(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', yearId) schoolYearId: string,
  ) {
    return this.loans.requests(ctx, schoolYearId);
  }

  @Post('textbook-loan-requests/:id/decide')
  decideRequest(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('textbookLoanRequest'))) id: string,
    @Body(new ZodValidationPipe(DecideTextbookLoanRequestSchema)) body: DecideTextbookLoanRequest,
  ) {
    return this.loans.decideRequest(ctx, id, body);
  }

  @Post('textbook-loan-requests/:id/withdraw')
  withdrawRequest(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('textbookLoanRequest'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.loans.withdrawRequest(ctx, id, body);
  }

  @Post('textbook-loans')
  deliver(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateTextbookLoanSchema)) body: CreateTextbookLoan,
  ) {
    return this.loans.deliver(ctx, body);
  }

  @Get('textbook-loans')
  @ApiOkResponse({ schema: openApiSchema(z.array(TextbookLoanSchema)) })
  list(@CurrentSchool() ctx: SchoolContext, @Query('schoolYearId', yearId) schoolYearId: string) {
    return this.loans.loans(ctx, schoolYearId);
  }

  @Post('textbook-loans/:id/return')
  giveBack(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('textbookLoan'))) id: string,
    @Body(new ZodValidationPipe(ReturnTextbookLoanSchema)) body: ReturnTextbookLoan,
  ) {
    return this.loans.giveBack(ctx, id, body);
  }

  @Post('textbook-loans/:id/cancel')
  cancelLoan(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('textbookLoan'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.loans.cancelLoan(ctx, id, body);
  }

  @Post('textbook-aids')
  createAid(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateTextbookAidSchema)) body: CreateTextbookAid,
  ) {
    return this.loans.createAid(ctx, body);
  }

  @Get('textbook-aids')
  @ApiOkResponse({ schema: openApiSchema(z.array(TextbookAidSchema)) })
  aids(@CurrentSchool() ctx: SchoolContext, @Query('schoolYearId', yearId) schoolYearId: string) {
    return this.loans.aids(ctx, schoolYearId);
  }

  @Post('textbook-aids/:id/cancel')
  cancelAid(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('textbookAid'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.loans.cancelAid(ctx, id, body);
  }

  /** What the student has on loan and when it goes back, the requests and the aids. */
  @Get('students/:id/textbook-loans')
  @ApiOkResponse({ schema: openApiSchema(StudentTextbookLoansSchema) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.loans.forStudent(ctx, id);
  }
}
