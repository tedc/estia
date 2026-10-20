import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CreateStudentPlan,
  CreateStudentPlanSchema,
  idOf,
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

  /** Versions of a student's PEI and PDP (no content). Audited. */
  @Get('students/:id/plans')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentPlanVersionSchema)) })
  list(@CurrentSchool() ctx: SchoolContext, @Param('id', studentIdPipe) id: string) {
    return this.plans.list(ctx, id);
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
