import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  DateSchema,
  idOf,
  JustificationMotivesOfferedSchema,
  type RecordStudentAthlete,
  RecordStudentAthleteSchema,
  StudentAthleteRowSchema,
  StudentAthleteSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StudentAthletesService } from './student-athletes.service';

const studentIdPipe = new ZodValidationPipe(idOf('student'));
const schoolYearIdPipe = new ZodValidationPipe(idOf('schoolYear'));

@ApiTags('student-plans')
@Controller()
@UseGuards(SchoolContextGuard)
export class StudentAthletesController {
  constructor(private readonly athletes: StudentAthletesService) {}

  /** The presidenza recognises a student-athlete for a year, with the tutors (PLAN-8). */
  @Post('students/:id/student-athletes')
  record(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentIdPipe) id: string,
    @Body(new ZodValidationPipe(RecordStudentAthleteSchema)) body: RecordStudentAthlete,
  ) {
    return this.athletes.record(ctx, id, body);
  }

  @Get('students/:id/student-athletes')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentAthleteSchema)) })
  ofStudent(@CurrentSchool() ctx: SchoolContext, @Param('id', studentIdPipe) id: string) {
    return this.athletes.ofStudent(ctx, id);
  }

  /** The motives the justification form offers for the student on a date, today if none (PLAN-8). */
  @Get('students/:id/justification-motives')
  @ApiOkResponse({ schema: openApiSchema(JustificationMotivesOfferedSchema) })
  motivesOffered(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentIdPipe) id: string,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
  ) {
    return this.athletes.motivesOffered(ctx, id, date);
  }

  @Post('student-athletes/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('studentAthlete'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.athletes.cancel(ctx, id, body);
  }

  /** The student-athletes I am the school tutor of in a school year, with their PFP. */
  @Get('me/student-athletes')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentAthleteRowSchema)) })
  mine(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', schoolYearIdPipe) schoolYearId: string,
  ) {
    return this.athletes.list(ctx, schoolYearId, 'mine');
  }

  /** Every student-athlete of a school year, for the office. */
  @Get('student-athletes')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentAthleteRowSchema)) })
  all(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', schoolYearIdPipe) schoolYearId: string,
  ) {
    return this.athletes.list(ctx, schoolYearId, 'all');
  }
}
