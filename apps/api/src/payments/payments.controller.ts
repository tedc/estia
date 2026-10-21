import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  ClassPaymentsSchema,
  CreatedPaymentNoticesSchema,
  type CreatePaymentNotices,
  CreatePaymentNoticesSchema,
  idOf,
  PaymentNoticeSchema,
  type SimulatePayment,
  SimulatePaymentSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PaymentsService } from './payments.service';

const noticeId = new ZodValidationPipe(idOf('paymentNotice'));

@ApiTags('payments')
@Controller()
@UseGuards(SchoolContextGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** One pagoPA position per student: a student, a class, or the participants of a trip. */
  @Post('payment-notices')
  @ApiCreatedResponse({ schema: openApiSchema(CreatedPaymentNoticesSchema) })
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreatePaymentNoticesSchema)) body: CreatePaymentNotices,
  ) {
    return this.payments.create(ctx, body);
  }

  @Get('students/:id/payment-notices')
  @ApiOkResponse({ schema: openApiSchema(z.array(PaymentNoticeSchema)) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.payments.forStudent(ctx, id);
  }

  @Get('classes/:id/payment-notices')
  @ApiOkResponse({ schema: openApiSchema(ClassPaymentsSchema) })
  forClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.payments.forClass(ctx, id);
  }

  @Post('payment-notices/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', noticeId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.payments.cancel(ctx, id, body);
  }

  /** Reads the position at the payment partner and records a payment it reports. */
  @Post('payment-notices/:id/refresh')
  @ApiCreatedResponse({ schema: openApiSchema(PaymentNoticeSchema) })
  refresh(@CurrentSchool() ctx: SchoolContext, @Param('id', noticeId) id: string) {
    return this.payments.refresh(ctx, id);
  }

  /** Development only: exists with `PAYMENTS_DRIVER=fake`, 404 otherwise. */
  @Post('payment-notices/:id/simulate-payment')
  @ApiCreatedResponse({ schema: openApiSchema(PaymentNoticeSchema) })
  simulatePayment(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', noticeId) id: string,
    @Body(new ZodValidationPipe(SimulatePaymentSchema)) body: SimulatePayment,
  ) {
    return this.payments.simulatePayment(ctx, id, body);
  }
}
