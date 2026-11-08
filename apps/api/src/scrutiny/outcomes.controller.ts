import { Body, Controller, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CompleteOutcome,
  CompleteOutcomeSchema,
  CreatedResponseSchema,
  type CreateMinutes,
  CreateMinutesSchema,
  idOf,
  MinutesVersionSchema,
  PublishedOutcomesSchema,
  type RecordCitizenshipEssay,
  RecordCitizenshipEssaySchema,
  type RecordRecoveryResult,
  RecordRecoveryResultSchema,
  ReportCardSchema,
  ScrutinyBoardSchema,
  ScrutinyDebtSchema,
  type SetCoordinator,
  SetCoordinatorSchema,
  type SetOutcome,
  SetOutcomeSchema,
  StudentReportCardsSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { OutcomesService } from './outcomes.service';
import { reportCardPdf } from './report-card-pdf';

const scrutinyId = new ZodValidationPipe(idOf('scrutiny'));

@ApiTags('scrutiny')
@Controller()
@UseGuards(SchoolContextGuard)
export class OutcomesController {
  constructor(private readonly outcomes: OutcomesService) {}

  /** The coordinator of the class: chairs its council for the principal. */
  @Post('classes/:id/coordinator')
  setCoordinator(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Body(new ZodValidationPipe(SetCoordinatorSchema)) body: SetCoordinator,
  ) {
    return this.outcomes.setCoordinator(ctx, id, body);
  }

  @Post('scrutinies/:id/outcomes')
  setOutcome(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Body(new ZodValidationPipe(SetOutcomeSchema)) body: SetOutcome,
  ) {
    return this.outcomes.setOutcome(ctx, id, body);
  }

  @Get('scrutinies/:id/board')
  @ApiOkResponse({ schema: openApiSchema(ScrutinyBoardSchema) })
  board(@CurrentSchool() ctx: SchoolContext, @Param('id', scrutinyId) id: string) {
    return this.outcomes.board(ctx, id);
  }

  /** The chair publishes the tabellone of the closed final scrutinio to the families (SCR-3). */
  @Post('scrutinies/:id/publish')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  publish(@CurrentSchool() ctx: SchoolContext, @Param('id', scrutinyId) id: string) {
    return this.outcomes.publish(ctx, id);
  }

  /** The published tabellone of the class: names and «ammesso / non ammesso», nothing else. */
  @Get('classes/:id/published-outcomes')
  @ApiOkResponse({ schema: openApiSchema(PublishedOutcomesSchema) })
  publishedOutcomes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.outcomes.publishedOutcomes(ctx, id);
  }

  /** The pagella as a PDF, for whoever may read it (the family, the student, the staff). */
  @Get('scrutinies/:id/report-cards/:studentId/pdf')
  @ApiProduces('application/pdf')
  async reportCardPdf(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('studentId', new ZodValidationPipe(idOf('student'))) studentId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const pdf = await reportCardPdf(await this.outcomes.reportCard(ctx, id, studentId));
    void reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', 'attachment; filename="pagella.pdf"')
      .header('cache-control', 'no-store');
    return Buffer.from(pdf);
  }

  /** A student's report cards (closed scrutinies), for the family and the student. */
  @Get('students/:id/report-cards')
  @ApiOkResponse({ schema: openApiSchema(StudentReportCardsSchema) })
  reportCardsOf(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.outcomes.reportCardsOf(ctx, id);
  }

  @Get('scrutinies/:id/report-cards/:studentId')
  @ApiOkResponse({ schema: openApiSchema(ReportCardSchema) })
  reportCard(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('studentId', new ZodValidationPipe(idOf('student'))) studentId: string,
  ) {
    return this.outcomes.reportCard(ctx, id, studentId);
  }

  /** The elaborato di cittadinanza of a student suspended with 6 in behaviour (L. 150/2024). */
  @Post('scrutinies/:id/citizenship-essays')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  recordEssay(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Body(new ZodValidationPipe(RecordCitizenshipEssaySchema)) body: RecordCitizenshipEssay,
  ) {
    return this.outcomes.recordEssay(ctx, id, body);
  }

  @Post('citizenship-essays/:id/cancel')
  cancelEssay(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('citizenshipEssay'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.outcomes.cancelEssay(ctx, id, body);
  }

  /** September: completing the scrutinio of a suspended student after the recovery tests. */
  @Post('scrutinies/:id/completions')
  complete(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Body(new ZodValidationPipe(CompleteOutcomeSchema)) body: CompleteOutcome,
  ) {
    return this.outcomes.complete(ctx, id, body);
  }

  @Post('deferred-outcomes/:id/cancel')
  cancelDeferred(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('deferredOutcome'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.outcomes.cancelDeferred(ctx, id, body);
  }

  @Get('scrutinies/:id/minutes')
  @ApiOkResponse({ schema: openApiSchema(z.array(MinutesVersionSchema)) })
  minutes(@CurrentSchool() ctx: SchoolContext, @Param('id', scrutinyId) id: string) {
    return this.outcomes.minutes(ctx, id);
  }

  @Post('scrutinies/:id/minutes')
  addMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Body(new ZodValidationPipe(CreateMinutesSchema)) body: CreateMinutes,
  ) {
    return this.outcomes.addMinutes(ctx, id, body);
  }

  @Post('scrutinies/:id/minutes/:version/approve')
  approveMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('version', new ZodValidationPipe(z.coerce.number().int().min(1).max(999)))
    version: number,
  ) {
    return this.outcomes.approveMinutes(ctx, id, version);
  }

  @Post('recovery-results')
  recordRecovery(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RecordRecoveryResultSchema)) body: RecordRecoveryResult,
  ) {
    return this.outcomes.recordRecovery(ctx, body);
  }

  @Post('recovery-results/:id/cancel')
  cancelRecovery(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('recoveryResult'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.outcomes.cancelRecovery(ctx, id, body);
  }

  /** Debts (carenze) of closed final scrutini, with the recovery results: for the family too. */
  @Get('students/:id/debts')
  @ApiOkResponse({ schema: openApiSchema(z.array(ScrutinyDebtSchema)) })
  debts(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.outcomes.debtsOfStudent(ctx, id);
  }
}
