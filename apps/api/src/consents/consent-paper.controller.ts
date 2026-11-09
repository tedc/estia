import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  ConsentPaperSignersSchema,
  DateSchema,
  idOf,
  type RecordPaperConsent,
  RecordPaperConsentSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ConsentPaperService } from './consent-paper.service';

const requestId = new ZodValidationPipe(idOf('consentRequest'));

/** Forms on paper (HYB-2): the office records the signed slips, for the administration only. */
@ApiTags('consents')
@Controller('consent-requests/:id')
@UseGuards(SchoolContextGuard)
export class ConsentPaperController {
  constructor(private readonly paper: ConsentPaperService) {}

  /**
   * Who may sign the slip: the student of age, or the guardians who may act, on `on` (the date
   * written on the sheet, today when omitted), the same date the recording is judged by.
   */
  @Get('paper-signers')
  @ApiOkResponse({ schema: openApiSchema(ConsentPaperSignersSchema) })
  signers(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Query('on', new ZodValidationPipe(DateSchema.optional())) on?: string,
  ) {
    return this.paper.signers(ctx, id, on);
  }

  /** The slip signed and handed in: counts as the answer in the register. */
  @Post('paper-answer')
  record(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(RecordPaperConsentSchema)) body: RecordPaperConsent,
  ) {
    return this.paper.record(ctx, id, body);
  }

  /** A slip recorded by mistake: cancelled with a reason, with its answer. */
  @Post('paper-answer/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', requestId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.paper.cancel(ctx, id, body);
  }
}
