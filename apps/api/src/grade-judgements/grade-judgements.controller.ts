import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type ClassJudgementsQuery,
  ClassJudgementsQuerySchema,
  ClassJudgementsSchema,
  type CreateGradeJudgement,
  CreateGradeJudgementSchema,
  idOf,
  StudentJudgementsSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { GradeJudgementsService } from './grade-judgements.service';

/**
 * Judgements of everyday tests (ORD-8): the register of a class where tests are evaluated with
 * judgements (the primaria, by default), and what a student's family sees of them.
 */
@ApiTags('register')
@Controller()
@UseGuards(SchoolContextGuard)
export class GradeJudgementsController {
  constructor(private readonly judgements: GradeJudgementsService) {}

  /** The judgements of the class, its scale with the keys, each student's trend (no mean). */
  @Get('classes/:id/judgements')
  @ApiOkResponse({ schema: openApiSchema(ClassJudgementsSchema) })
  ofClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query(new ZodValidationPipe(ClassJudgementsQuerySchema)) query: ClassJudgementsQuery,
  ) {
    return this.judgements.ofClass(ctx, id, query.subjectId);
  }

  @Post('judgements')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateGradeJudgementSchema)) body: CreateGradeJudgement,
  ) {
    return this.judgements.create(ctx, body);
  }

  /** Never deleted: cancelled with a reason, and it stays in the register struck through. */
  @Post('judgements/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('gradeJudgement'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.judgements.cancel(ctx, id, body);
  }

  @Get('students/:id/judgements')
  @ApiOkResponse({ schema: openApiSchema(StudentJudgementsSchema) })
  ofStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.judgements.ofStudent(ctx, id);
  }
}
