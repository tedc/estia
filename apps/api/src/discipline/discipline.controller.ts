import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AppealSchema,
  type CancelRequest,
  CancelRequestSchema,
  type CreateDisciplinaryMeasure,
  CreateDisciplinaryMeasureSchema,
  type DecideAppeal,
  DecideAppealSchema,
  DisciplinaryMeasureSchema,
  type FileAppeal,
  FileAppealSchema,
  idOf,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DisciplineService } from './discipline.service';

@ApiTags('discipline')
@Controller()
@UseGuards(SchoolContextGuard)
export class DisciplineController {
  constructor(private readonly discipline: DisciplineService) {}

  @Post('disciplinary-measures')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateDisciplinaryMeasureSchema)) body: CreateDisciplinaryMeasure,
  ) {
    return this.discipline.create(ctx, body);
  }

  @Post('disciplinary-measures/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryMeasure'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.discipline.cancel(ctx, id, body);
  }

  /** Restricted: the presidenza, the student's teachers, guardians and the student. */
  @Get('students/:id/disciplinary-measures')
  @ApiOkResponse({ schema: openApiSchema(z.array(DisciplinaryMeasureSchema)) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.discipline.forStudent(ctx, id);
  }

  /** An appeal to the organo di garanzia: the family or the student of age, within the days. */
  @Post('disciplinary-measures/:id/appeals')
  fileAppeal(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryMeasure'))) id: string,
    @Body(new ZodValidationPipe(FileAppealSchema)) body: FileAppeal,
  ) {
    return this.discipline.fileAppeal(ctx, id, body);
  }

  @Get('disciplinary-measures/:id/appeals')
  @ApiOkResponse({ schema: openApiSchema(z.array(AppealSchema)) })
  appeals(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryMeasure'))) id: string,
  ) {
    return this.discipline.appeals(ctx, id);
  }

  /** The decision of the organo di garanzia, once; an accepted appeal annuls the measure. */
  @Post('disciplinary-appeals/:id/decision')
  decideAppeal(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryAppeal'))) id: string,
    @Body(new ZodValidationPipe(DecideAppealSchema)) body: DecideAppeal,
  ) {
    return this.discipline.decideAppeal(ctx, id, body);
  }
}
