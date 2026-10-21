import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  CommonPlanMeasureSchema,
  type CreateStudentPlan,
  CreateStudentPlanSchema,
  idOf,
  PlanMeasuresSchema,
  PlanTemplatesSchema,
  StudentPlanSchema,
  StudentPlanVersionSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StudentPlansService } from './student-plans.service';

const studentIdPipe = new ZodValidationPipe(idOf('student'));

@ApiTags('student-plans')
@Controller()
@UseGuards(SchoolContextGuard)
export class StudentPlansController {
  constructor(private readonly plans: StudentPlansService) {}

  /** Section keys and titles of the PEI and PDP models. */
  @Get('student-plan-templates')
  @ApiOkResponse({ schema: openApiSchema(PlanTemplatesSchema) })
  templates(@CurrentSchool() ctx: SchoolContext) {
    return this.plans.templates(ctx);
  }

  /** Measures often written in a PDP or PEI, with a stable code: proposed when writing. */
  @Get('plan-measure-vocabulary')
  @ApiOkResponse({ schema: openApiSchema(z.array(CommonPlanMeasureSchema)) })
  vocabulary(@CurrentSchool() ctx: SchoolContext) {
    return this.plans.commonMeasures(ctx);
  }

  /** Versions of a student's PEI and PDP (no content). Audited. */
  @Get('students/:id/plans')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentPlanVersionSchema)) })
  list(@CurrentSchool() ctx: SchoolContext, @Param('id', studentIdPipe) id: string) {
    return this.plans.list(ctx, id);
  }

  /** Compensatory and dispensatory measures in force, optionally for one subject. Audited. */
  @Get('students/:id/plan-measures')
  @ApiOkResponse({ schema: openApiSchema(PlanMeasuresSchema) })
  measures(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentIdPipe) id: string,
    @Query('subjectId', new ZodValidationPipe(idOf('subject').optional())) subjectId?: string,
  ) {
    return this.plans.measures(ctx, id, subjectId);
  }

  @Post('students/:id/plans')
  createVersion(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentIdPipe) id: string,
    @Body(new ZodValidationPipe(CreateStudentPlanSchema)) body: CreateStudentPlan,
  ) {
    return this.plans.createVersion(ctx, id, body);
  }

  /** One version with its content. Audited. */
  @Get('student-plans/:id')
  @ApiOkResponse({ schema: openApiSchema(StudentPlanSchema) })
  read(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('studentPlan'))) id: string,
  ) {
    return this.plans.read(ctx, id);
  }
}
