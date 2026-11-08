import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type ConfirmGradeProposal,
  ConfirmGradeProposalSchema,
  type ConfirmGradeProposals,
  ConfirmGradeProposalsSchema,
  GradeProposalListSchema,
  idOf,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { GradeProposalsService } from './grade-proposals.service';

const assessmentId = new ZodValidationPipe(idOf('assessment'));
const proposalId = new ZodValidationPipe(idOf('gradeProposal'));

/** Proposed grades of external tools (PRV-2): grades only when the teacher confirms them. */
@ApiTags('grade-proposals')
@Controller()
@UseGuards(SchoolContextGuard)
export class GradeProposalsController {
  constructor(private readonly proposals: GradeProposalsService) {}

  @Get('grade-proposals/pending')
  @ApiOkResponse({ schema: openApiSchema(GradeProposalListSchema) })
  pending(@CurrentSchool() ctx: SchoolContext) {
    return this.proposals.pending(ctx);
  }

  @Get('assessments/:id/grade-proposals')
  @ApiOkResponse({ schema: openApiSchema(GradeProposalListSchema) })
  list(@CurrentSchool() ctx: SchoolContext, @Param('id', assessmentId) id: string) {
    return this.proposals.list(ctx, id);
  }

  @Post('assessments/:id/grade-proposals/confirm')
  confirmMany(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', assessmentId) id: string,
    @Body(new ZodValidationPipe(ConfirmGradeProposalsSchema)) body: ConfirmGradeProposals,
  ) {
    return this.proposals.confirmMany(ctx, id, body);
  }

  @Post('grade-proposals/:id/confirm')
  confirmOne(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', proposalId) id: string,
    @Body(new ZodValidationPipe(ConfirmGradeProposalSchema)) body: ConfirmGradeProposal,
  ) {
    return this.proposals.confirmOne(ctx, id, body);
  }

  @Post('grade-proposals/:id/discard')
  discard(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', proposalId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.proposals.discard(ctx, id, body);
  }
}
