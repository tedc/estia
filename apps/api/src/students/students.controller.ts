import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  idOf,
  StudentLessonSchema,
  type StudentLessonsQuery,
  StudentLessonsQuerySchema,
  StudentOverviewSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StudentOverviewService } from './student-overview.service';

@ApiTags('students')
@Controller('students')
@UseGuards(SchoolContextGuard)
export class StudentsController {
  constructor(private readonly overview: StudentOverviewService) {}

  @Get(':id/overview')
  @ApiOkResponse({ schema: openApiSchema(StudentOverviewSchema) })
  getOverview(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.overview.overview(ctx, id);
  }

  /** What was done in class: topics and homework of the student's lessons («fatto oggi»). */
  @Get(':id/lessons')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentLessonSchema)) })
  getLessons(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
    @Query(new ZodValidationPipe(StudentLessonsQuerySchema)) query: StudentLessonsQuery,
  ) {
    return this.overview.lessons(ctx, id, query.from, query.to);
  }
}
