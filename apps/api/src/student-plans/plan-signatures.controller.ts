import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  idOf,
  type RecordPlanPaperSignature,
  RecordPlanPaperSignatureSchema,
} from '@registro/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PlanSignaturesService } from './plan-signatures.service';

/** PEI, PDP and PFI signed on paper, and mistaken signatures cancelled (HYB-6). */
@ApiTags('student-plans')
@Controller()
@UseGuards(SchoolContextGuard)
export class PlanSignaturesController {
  constructor(private readonly signatures: PlanSignaturesService) {}

  /** «Firmato su carta»: a guardian (or the student) signed the printed version on a date. */
  @Post('student-plans/:id/paper-signatures')
  recordPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('studentPlan'))) id: string,
    @Body(new ZodValidationPipe(RecordPlanPaperSignatureSchema)) body: RecordPlanPaperSignature,
  ) {
    return this.signatures.recordPaper(ctx, id, body);
  }

  @Post('student-plan-paper-signatures/:id/cancel')
  cancelPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('planPaperSignature'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.signatures.cancelPaper(ctx, id, body);
  }

  /** A signature given in the register by mistake, cancelled with a reason. */
  @Post('student-plan-signatures/:id/cancel')
  cancelRegister(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('planSignature'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.signatures.cancelRegister(ctx, id, body);
  }
}
