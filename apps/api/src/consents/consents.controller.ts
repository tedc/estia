import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AnswerConsent,
  AnswerConsentSchema,
  type CancelRequest,
  CancelRequestSchema,
  ConsentFormSummarySchema,
  ConsentStatusSchema,
  type CreateConsentForm,
  CreateConsentFormSchema,
  idOf,
  MyConsentRequestSchema,
  PublishedConsentFormSchema,
  StudentConsentRequestSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ConsentsService } from './consents.service';

const cancelBody = new ZodValidationPipe(CancelRequestSchema);

@ApiTags('consents')
@Controller()
@UseGuards(SchoolContextGuard)
export class ConsentsController {
  constructor(private readonly consents: ConsentsService) {}

  @Post('consent-forms')
  @ApiOkResponse({ schema: openApiSchema(PublishedConsentFormSchema) })
  publish(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateConsentFormSchema)) body: CreateConsentForm,
  ) {
    return this.consents.publish(ctx, body);
  }

  /** The forms of the school (the administration) or my own, newest first, with the tally. */
  @Get('consent-forms')
  @ApiOkResponse({ schema: openApiSchema(z.array(ConsentFormSummarySchema)) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.consents.list(ctx);
  }

  /** Every form a student was asked, with who answered and when: for the administration. */
  @Get('students/:id/consent-requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentConsentRequestSchema)) })
  ofStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.consents.ofStudent(ctx, id);
  }

  @Post('consent-forms/:id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('consentForm'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.consents.withdraw(ctx, id, body);
  }

  /** Who answered what, by class: the administration, the author, the teachers of the classes. */
  @Get('consent-forms/:id/status')
  @ApiOkResponse({ schema: openApiSchema(ConsentStatusSchema) })
  status(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('consentForm'))) id: string,
  ) {
    return this.consents.status(ctx, id);
  }

  @Get('me/consent-requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(MyConsentRequestSchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.consents.mine(ctx);
  }

  @Post('consent-requests/:id/answer')
  answer(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('consentRequest'))) id: string,
    @Body(new ZodValidationPipe(AnswerConsentSchema)) body: AnswerConsent,
  ) {
    return this.consents.answer(ctx, id, body);
  }

  /** Withdrawing a given consent (GDPR, art. 7, c. 3); a new answer can follow. */
  @Post('consent-responses/:id/revoke')
  revoke(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('consentResponse'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.consents.revoke(ctx, id, body);
  }
}
