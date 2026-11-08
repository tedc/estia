import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AppointPfiTutor,
  AppointPfiTutorSchema,
  type ApproveStudentPlan,
  ApproveStudentPlanSchema,
  type CancelRequest,
  CancelRequestSchema,
  idOf,
  PfiTuteeSchema,
  PfiTutorSchema,
  PlanDeadlineRowSchema,
  PlanDeadlinesSchema,
  type PlanDeadlinesSettings,
  PlanDeadlinesSettingsSchema,
  PlanNeedSchema,
  PlanRemindersResultSchema,
  type RecordPlanNeed,
  RecordPlanNeedSchema,
  type SendPlanReminders,
  SendPlanRemindersSchema,
  type SignStudentPlan,
  SignStudentPlanSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PlanCycleService } from './plan-cycle.service';

const planIdPipe = new ZodValidationPipe(idOf('studentPlan'));
const studentIdPipe = new ZodValidationPipe(idOf('student'));
const schoolYearIdPipe = new ZodValidationPipe(idOf('schoolYear'));

@ApiTags('student-plans')
@Controller()
@UseGuards(SchoolContextGuard)
export class PlanCycleController {
  constructor(private readonly cycle: PlanCycleService) {}

  /** Approval of a version by the GLO (PEI) or the class council (PDP, PFI). */
  @Post('student-plans/:id/approve')
  approve(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', planIdPipe) id: string,
    @Body(new ZodValidationPipe(ApproveStudentPlanSchema)) body: ApproveStudentPlan,
  ) {
    return this.cycle.approve(ctx, id, body);
  }

  @Post('student-plan-approvals/:id/cancel')
  cancelApproval(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('planApproval'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.cycle.cancelApproval(ctx, id, body);
  }

  /** The family acknowledges or signs an approved version, once. */
  @Post('student-plans/:id/sign')
  sign(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', planIdPipe) id: string,
    @Body(new ZodValidationPipe(SignStudentPlanSchema)) body: SignStudentPlan,
  ) {
    return this.cycle.sign(ctx, id, body);
  }

  /** That the student needs a PEI or a PDP (certification, diagnosis), before any version. */
  @Post('students/:id/plan-needs')
  recordNeed(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
    @Body(new ZodValidationPipe(RecordPlanNeedSchema)) body: RecordPlanNeed,
  ) {
    return this.cycle.recordNeed(ctx, id, body);
  }

  @Get('students/:id/plan-needs')
  @ApiOkResponse({ schema: openApiSchema(z.array(PlanNeedSchema)) })
  needs(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.cycle.needs(ctx, id);
  }

  @Post('plan-needs/:id/cancel')
  cancelNeed(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('planNeed'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.cycle.cancelNeed(ctx, id, body);
  }

  @Get('students/:id/pfi-tutors')
  @ApiOkResponse({ schema: openApiSchema(z.array(PfiTutorSchema)) })
  tutors(@CurrentSchool() ctx: SchoolContext, @Param('id', studentIdPipe) id: string) {
    return this.cycle.tutors(ctx, id);
  }

  /** The students I am the PFI tutor of in a school year, with their class. */
  @Get('me/pfi-tutees')
  @ApiOkResponse({ schema: openApiSchema(z.array(PfiTuteeSchema)) })
  myTutees(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', schoolYearIdPipe) schoolYearId: string,
  ) {
    return this.cycle.tutees(ctx, schoolYearId, 'mine');
  }

  /** Every PFI tutor appointed for a school year, for the office. */
  @Get('pfi-tutors')
  @ApiOkResponse({ schema: openApiSchema(z.array(PfiTuteeSchema)) })
  allTutees(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', schoolYearIdPipe) schoolYearId: string,
  ) {
    return this.cycle.tutees(ctx, schoolYearId, 'all');
  }

  @Post('students/:id/pfi-tutors')
  appointTutor(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentIdPipe) id: string,
    @Body(new ZodValidationPipe(AppointPfiTutorSchema)) body: AppointPfiTutor,
  ) {
    return this.cycle.appointTutor(ctx, id, body);
  }

  @Post('pfi-tutors/:id/cancel')
  cancelTutor(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('pfiTutor'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.cycle.cancelTutor(ctx, id, body);
  }

  @Get('school/plan-deadlines')
  @ApiOkResponse({ schema: openApiSchema(PlanDeadlinesSchema) })
  deadlines(@CurrentSchool() ctx: SchoolContext) {
    return this.cycle.deadlines(ctx);
  }

  /** The school's own deadlines (MM-DD); null restores the default. */
  @Post('school/plan-deadlines')
  updateDeadlines(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PlanDeadlinesSettingsSchema)) body: PlanDeadlinesSettings,
  ) {
    return this.cycle.updateDeadlines(ctx, body);
  }

  /** Deadlines of the year, met or missed: existence and state of the plans, never content. */
  @Get('plan-deadlines')
  @ApiOkResponse({ schema: openApiSchema(z.array(PlanDeadlineRowSchema)) })
  deadlineStatus(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.cycle.deadlineStatus(ctx, schoolYearId);
  }

  /** The reminders of the deadlines coming, now: what the worker does every day (PLAN-6). */
  @Post('plan-deadlines/reminders')
  @ApiOkResponse({ schema: openApiSchema(PlanRemindersResultSchema) })
  sendReminders(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SendPlanRemindersSchema)) body: SendPlanReminders,
  ) {
    return this.cycle.sendReminders(ctx, body);
  }
}
