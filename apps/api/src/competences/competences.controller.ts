import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CertificateSchema,
  CompetenceModelSchema,
  type CreateCompetenceModel,
  CreateCompetenceModelSchema,
  idOf,
  type RecordCertificate,
  RecordCertificateSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CompetencesService } from './competences.service';

const certificateId = new ZodValidationPipe(idOf('competenceCertificate'));

@ApiTags('competences')
@Controller()
@UseGuards(SchoolContextGuard)
export class CompetencesController {
  constructor(private readonly competences: CompetencesService) {}

  /** Without a definition: the default model of the domain. */
  @Post('competence-models')
  createModel(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateCompetenceModelSchema)) body: CreateCompetenceModel,
  ) {
    return this.competences.createModel(ctx, body);
  }

  @Get('competence-models')
  @ApiOkResponse({ schema: openApiSchema(z.array(CompetenceModelSchema)) })
  models(@CurrentSchool() ctx: SchoolContext) {
    return this.competences.models(ctx);
  }

  @Post('competence-certificates')
  record(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RecordCertificateSchema)) body: RecordCertificate,
  ) {
    return this.competences.record(ctx, body);
  }

  @Post('competence-certificates/:id/issue')
  issue(@CurrentSchool() ctx: SchoolContext, @Param('id', certificateId) id: string) {
    return this.competences.issue(ctx, id);
  }

  @Post('competence-certificates/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', certificateId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.competences.cancel(ctx, id, body);
  }

  @Get('students/:id/competence-certificates')
  @ApiOkResponse({ schema: openApiSchema(z.array(CertificateSchema)) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.competences.forStudent(ctx, id);
  }
}
