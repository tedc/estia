import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AssessmentLimitsSchema,
  type CancelRequest,
  CancelRequestSchema,
  DeliberationSchema,
  idOf,
  type RecordDeliberation,
  RecordDeliberationSchema,
  RecordedDeliberationSchema,
  type SetAssessmentLimits,
  SetAssessmentLimitsSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DeliberationsService } from './deliberations.service';

const deliberationId = new ZodValidationPipe(idOf('deliberation'));

@ApiTags('deliberations')
@Controller()
@UseGuards(SchoolContextGuard)
export class DeliberationsController {
  constructor(private readonly deliberations: DeliberationsService) {}

  /** A deliberation on an agenda item: quorum from the attendance, open or secret vote, next number. */
  @Post('body-meetings/:id/deliberations')
  @ApiOkResponse({ schema: openApiSchema(RecordedDeliberationSchema) })
  record(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('bodyMeeting'))) id: string,
    @Body(new ZodValidationPipe(RecordDeliberationSchema)) body: RecordDeliberation,
  ) {
    return this.deliberations.record(ctx, id, body);
  }

  /** The register of the deliberations of a body (a body is of one school year). */
  @Get('bodies/:id/deliberations')
  @ApiOkResponse({ schema: openApiSchema(z.array(DeliberationSchema)) })
  register(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('collegialBody'))) id: string,
  ) {
    return this.deliberations.register(ctx, id);
  }

  /** One deliberation with the acts it authorises. */
  @Get('deliberations/:id')
  @ApiOkResponse({ schema: openApiSchema(DeliberationSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', deliberationId) id: string) {
    return this.deliberations.get(ctx, id);
  }

  @Post('deliberations/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', deliberationId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.deliberations.cancel(ctx, id, body);
  }

  /** The limits on assessments in force, with the deliberation that set them. */
  @Get('school/assessment-limits')
  @ApiOkResponse({ schema: openApiSchema(AssessmentLimitsSchema) })
  assessmentLimits(@CurrentSchool() ctx: SchoolContext) {
    return this.deliberations.assessmentLimits(ctx);
  }

  /** The limits on assessments per day and week, citing the deliberation that sets them. */
  @Post('school/assessment-limits')
  setAssessmentLimits(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SetAssessmentLimitsSchema)) body: SetAssessmentLimits,
  ) {
    return this.deliberations.setAssessmentLimits(ctx, body);
  }
}
