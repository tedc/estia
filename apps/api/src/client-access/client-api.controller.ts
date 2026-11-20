import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ClientAssessmentListSchema,
  ClientGradingSchema,
  ClientMeSchema,
  ClientStudentListSchema,
  ClientTimetablePlanningSchema,
  type CreateGradeProposals,
  CreateGradeProposalsSchema,
  DateSchema,
  idOf,
  type SendTimetableDraft,
  SendTimetableDraftSchema,
  SentTimetableDraftSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ClientApiService } from './client-api.service';
import { ClientTimetableService } from './client-timetable.service';
import { type ClientContext, ClientTokenGuard, CurrentClient } from './client-token.guard';

const assessmentId = new ZodValidationPipe(idOf('assessment'));
const optionalDate = new ZodValidationPipe(DateSchema.optional());
const optionalYear = new ZodValidationPipe(idOf('schoolYear').optional());

/**
 * The routes of an external tool, with its Bearer token only (PRV-2): who it works for and its
 * own disconnection, the teacher's assessments and their students, and proposed grades. Every
 * call is in audit_log with the tool.
 */
@ApiTags('client-access')
@ApiBearerAuth()
@Controller('client')
@UseGuards(ClientTokenGuard)
export class ClientApiController {
  constructor(
    private readonly api: ClientApiService,
    private readonly timetable: ClientTimetableService,
  ) {}

  @Get('me')
  @ApiOkResponse({ schema: openApiSchema(ClientMeSchema) })
  me(@CurrentClient() ctx: ClientContext) {
    return this.api.me(ctx);
  }

  /** «Scollega» in the tool: the access ends at once. */
  @Post('disconnect')
  @HttpCode(200)
  disconnect(@CurrentClient() ctx: ClientContext) {
    return this.api.disconnect(ctx);
  }

  /** The school's scale and whether it keeps points: the tool proposes grades the register reads. */
  @Get('grading')
  @ApiOkResponse({ schema: openApiSchema(ClientGradingSchema) })
  grading(@CurrentClient() ctx: ClientContext) {
    return this.api.grading(ctx);
  }

  @Get('assessments')
  @ApiOkResponse({ schema: openApiSchema(ClientAssessmentListSchema) })
  assessments(
    @CurrentClient() ctx: ClientContext,
    @Query('from', optionalDate) from?: string,
    @Query('to', optionalDate) to?: string,
  ) {
    return this.api.listAssessments(ctx, from, to);
  }

  @Get('assessments/:id/students')
  @ApiOkResponse({ schema: openApiSchema(ClientStudentListSchema) })
  students(@CurrentClient() ctx: ClientContext, @Param('id', assessmentId) id: string) {
    return this.api.listStudents(ctx, id);
  }

  @Post('assessments/:id/grade-proposals')
  propose(
    @CurrentClient() ctx: ClientContext,
    @Param('id', assessmentId) id: string,
    @Body(new ZodValidationPipe(CreateGradeProposalsSchema)) body: CreateGradeProposals,
  ) {
    return this.api.propose(ctx, id, body);
  }

  /** «Orario» (TOOL-1): the data of a year for the generator; the latest year without one. */
  @Get('timetable/planning')
  @ApiOkResponse({ schema: openApiSchema(ClientTimetablePlanningSchema) })
  timetablePlanning(
    @CurrentClient() ctx: ClientContext,
    @Query('schoolYearId', optionalYear) schoolYearId?: string,
  ) {
    return this.timetable.planning(ctx, schoolYearId);
  }

  /** «Orario» (TOOL-1): a generated timetable as a draft; the presidenza publishes it. */
  @Post('timetable/drafts')
  @ApiOkResponse({ schema: openApiSchema(SentTimetableDraftSchema) })
  sendTimetableDraft(
    @CurrentClient() ctx: ClientContext,
    @Body(new ZodValidationPipe(SendTimetableDraftSchema)) body: SendTimetableDraft,
  ) {
    return this.timetable.sendDraft(ctx, body);
  }
}
