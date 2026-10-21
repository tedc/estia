import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CandidateDebtSchema,
  type CreateSupportCourse,
  CreateSupportCourseSchema,
  type CreateSupportSession,
  CreateSupportSessionSchema,
  type EnrollSupport,
  EnrollSupportSchema,
  idOf,
  StudentSupportSchema,
  SupportCourseSchema,
  SupportCourseSummarySchema,
  type SupportOutcomeRequest,
  SupportOutcomeRequestSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { SupportService } from './support.service';

const courseId = new ZodValidationPipe(idOf('supportCourse'));
const enrollmentId = new ZodValidationPipe(idOf('supportEnrollment'));
const cancelBody = new ZodValidationPipe(CancelRequestSchema);

@ApiTags('support')
@Controller()
@UseGuards(SchoolContextGuard)
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post('support-courses')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateSupportCourseSchema)) body: CreateSupportCourse,
  ) {
    return this.support.create(ctx, body);
  }

  @Get('support-courses')
  @ApiOkResponse({ schema: openApiSchema(z.array(SupportCourseSummarySchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear').optional()))
    schoolYearId?: string,
  ) {
    return this.support.list(ctx, schoolYearId);
  }

  @Get('support-courses/:id')
  @ApiOkResponse({ schema: openApiSchema(SupportCourseSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', courseId) id: string) {
    return this.support.get(ctx, id);
  }

  @Post('support-courses/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', courseId) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.support.cancel(ctx, id, body);
  }

  /** Students with a debt in the course's subject not yet enrolled. */
  @Get('support-courses/:id/candidates')
  @ApiOkResponse({ schema: openApiSchema(z.array(CandidateDebtSchema)) })
  candidates(@CurrentSchool() ctx: SchoolContext, @Param('id', courseId) id: string) {
    return this.support.candidates(ctx, id);
  }

  @Post('support-courses/:id/enrollments')
  enroll(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', courseId) id: string,
    @Body(new ZodValidationPipe(EnrollSupportSchema)) body: EnrollSupport,
  ) {
    return this.support.enroll(ctx, id, body);
  }

  @Post('support-enrollments/:id/cancel')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', enrollmentId) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.support.withdraw(ctx, id, body);
  }

  @Post('support-enrollments/:id/outcome')
  outcome(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', enrollmentId) id: string,
    @Body(new ZodValidationPipe(SupportOutcomeRequestSchema)) body: SupportOutcomeRequest,
  ) {
    return this.support.recordOutcome(ctx, id, body);
  }

  @Post('support-courses/:id/sessions')
  addSession(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', courseId) id: string,
    @Body(new ZodValidationPipe(CreateSupportSessionSchema)) body: CreateSupportSession,
  ) {
    return this.support.addSession(ctx, id, body);
  }

  @Post('support-sessions/:id/cancel')
  cancelSession(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('supportSession'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.support.cancelSession(ctx, id, body);
  }

  @Get('students/:id/support-courses')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentSupportSchema)) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.support.forStudent(ctx, id);
  }
}
