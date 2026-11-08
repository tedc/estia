import { Body, Controller, Get, Headers, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  ClassPaymentsSchema,
  CreatedPaymentNoticesSchema,
  CreatedResponseSchema,
  type CreateInstalments,
  CreateInstalmentsSchema,
  type CreatePaymentNotices,
  CreatePaymentNoticesSchema,
  idOf,
  type PaymentCallbackBody,
  PaymentCallbackSchema,
  PaymentNoticeSchema,
  ReconciliationSchema,
  type RefundRequest,
  RefundRequestSchema,
  type SimulatePayment,
  SimulatePaymentSchema,
  TripPaymentsSchema,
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

  /** The refund of a paid notice, by bank transfer outside pagoPA: once, with a reason (PAG-6). */
  @Post('payment-notices/:id/refund')
  @ApiCreatedResponse({ schema: openApiSchema(CreatedResponseSchema) })
  refund(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', noticeId) id: string,
    @Body(new ZodValidationPipe(RefundRequestSchema)) body: RefundRequest,
  ) {
    return this.payments.refund(ctx, id, body);
  }

  /** Reads the position at the payment partner and records a payment it reports. */
  @Post('payment-notices/:id/refresh')
  @ApiCreatedResponse({ schema: openApiSchema(PaymentNoticeSchema) })
  refresh(@CurrentSchool() ctx: SchoolContext, @Param('id', noticeId) id: string) {
    return this.payments.refresh(ctx, id);
  }

  /** Acconto e saldo: one notice per instalment and student, in one act. */
  @Post('payment-notices/instalments')
  @ApiCreatedResponse({ schema: openApiSchema(CreatedPaymentNoticesSchema) })
  createInstalments(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateInstalmentsSchema)) body: CreateInstalments,
  ) {
    return this.payments.createInstalments(ctx, body);
  }

  /** How the payments of a field trip stand, student by student. */
  @Get('field-trips/:id/payments')
  @ApiOkResponse({ schema: openApiSchema(TripPaymentsSchema) })
  forTrip(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('fieldTrip'))) id: string,
  ) {
    return this.payments.forTrip(ctx, id);
  }

  /** Reads every open notice at the partner and cancels there the positions nobody knows. */
  @Post('payment-notices/reconcile')
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchema(ReconciliationSchema) })
  reconcile(@CurrentSchool() ctx: SchoolContext) {
    return this.payments.reconcile(ctx);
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

/**
 * The payment partner's callback: no session and no school header, authenticated by the
 * signature of the shared secret (`x-signature`, HMAC-SHA256 hex: docs/decisions.md).
 */
@ApiTags('payments')
@Controller()
export class PaymentCallbackController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('payments/callback')
  @HttpCode(200)
  callback(
    @Body(new ZodValidationPipe(PaymentCallbackSchema)) body: PaymentCallbackBody,
    @Headers('x-signature') signature?: string,
  ) {
    return this.payments.callback(body, signature);
  }
}
