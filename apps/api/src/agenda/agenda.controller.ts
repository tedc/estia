import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AgendaSchema,
  AssessmentCheckSchema,
  type CancelRequest,
  CancelRequestSchema,
  DateSchema,
  idOf,
  type PlanAssessment,
  PlanAssessmentSchema,
} from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { addDays, dateRange } from '../common/dates';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { AgendaService } from './agenda.service';

const optionalDatePipe = new ZodValidationPipe(DateSchema.optional());
const planPipe = new ZodValidationPipe(PlanAssessmentSchema);
const DEFAULT_DAYS = 14;

@ApiTags('agenda')
@Controller()
@UseGuards(SchoolContextGuard)
export class AgendaController {
  constructor(private readonly agendaService: AgendaService) {}

  /** Assessments and homework of every class the teacher teaches; by default the next two weeks. */
  @Get('me/agenda')
  @ApiOkResponse({ schema: openApiSchema(AgendaSchema) })
  getMyAgenda(
    @CurrentSchool() ctx: SchoolContext,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const start = from ?? todayInItaly();
    const range = dateRange(start, to ?? addDays(start, DEFAULT_DAYS));
    return this.agendaService.myAgenda(ctx, range.from, range.to);
  }

  /** Assessments and homework of a class; by default the next two weeks. */
  @Get('classes/:id/agenda')
  @ApiOkResponse({ schema: openApiSchema(AgendaSchema) })
  getAgenda(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const start = from ?? todayInItaly();
    const range = dateRange(start, to ?? addDays(start, DEFAULT_DAYS));
    return this.agendaService.agenda(ctx, id, range.from, range.to);
  }

  /** Warns before saving: the same limits `POST /assessments` enforces. */
  @Post('assessments/check')
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchema(AssessmentCheckSchema) })
  check(@CurrentSchool() ctx: SchoolContext, @Body(planPipe) body: PlanAssessment) {
    return this.agendaService.check(ctx, body);
  }

  @Post('assessments')
  plan(@CurrentSchool() ctx: SchoolContext, @Body(planPipe) body: PlanAssessment) {
    return this.agendaService.plan(ctx, body);
  }

  /** Shows the class the paper attached to the assessment, after its date (PRV-1). */
  @Post('assessments/:id/release-papers')
  releasePapers(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('assessment'))) id: string,
  ) {
    return this.agendaService.releasePapers(ctx, id);
  }

  @Post('assessments/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('assessment'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.agendaService.cancel(ctx, id, body);
  }
}
