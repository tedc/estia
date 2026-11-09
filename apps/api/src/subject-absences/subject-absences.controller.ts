import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type ClassSubjectAbsencesQuery,
  ClassSubjectAbsencesQuerySchema,
  ClassSubjectAbsencesSchema,
  idOf,
  StudentSubjectAbsencesSchema,
  type SubjectAbsencesQuery,
  SubjectAbsencesQuerySchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { SubjectAbsencesService } from './subject-absences.service';

@ApiTags('subject-absences')
@Controller()
@UseGuards(SchoolContextGuard)
export class SubjectAbsencesController {
  constructor(private readonly absences: SubjectAbsencesService) {}

  /** A student's absences subject by subject, with the lessons missed («nelle mie ore»). */
  @Get('students/:id/subject-absences')
  @ApiOkResponse({ schema: openApiSchema(StudentSubjectAbsencesSchema) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
    @Query(new ZodValidationPipe(SubjectAbsencesQuerySchema)) query: SubjectAbsencesQuery,
  ) {
    return this.absences.forStudent(ctx, id, query);
  }

  /** The hours each student of the class missed in one subject. */
  @Get('classes/:id/subject-absences')
  @ApiOkResponse({ schema: openApiSchema(ClassSubjectAbsencesSchema) })
  forClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query(new ZodValidationPipe(ClassSubjectAbsencesQuerySchema)) query: ClassSubjectAbsencesQuery,
  ) {
    return this.absences.forClass(ctx, id, query);
  }
}
