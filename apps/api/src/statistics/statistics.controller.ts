import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ClassAttendanceStatsSchema,
  type ClassAveragesQuery,
  ClassAveragesQuerySchema,
  ClassAveragesSchema,
  ClassRiskSchema,
  DateSchema,
  GradeStatsSchema,
  idOf,
  SchoolStatsSchema,
  UnsignedHoursStatsSchema,
} from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StatisticsService } from './statistics.service';

const classId = new ZodValidationPipe(idOf('classGroup'));
const optionalDate = new ZodValidationPipe(DateSchema.optional());

@ApiTags('statistics')
@Controller()
@UseGuards(SchoolContextGuard)
export class StatisticsController {
  constructor(private readonly statistics: StatisticsService) {}

  /** Absences of each student against the limit of the year. */
  @Get('classes/:id/statistics/attendance')
  @ApiOkResponse({ schema: openApiSchema(ClassAttendanceStatsSchema) })
  attendance(@CurrentSchool() ctx: SchoolContext, @Param('id', classId) id: string) {
    return this.statistics.attendance(ctx, id);
  }

  /** Students showing signals of dropping out (absences, falling grades, notes, insufficiencies). */
  @Get('classes/:id/statistics/risk')
  @ApiOkResponse({ schema: openApiSchema(ClassRiskSchema) })
  risk(@CurrentSchool() ctx: SchoolContext, @Param('id', classId) id: string) {
    return this.statistics.risk(ctx, id);
  }

  /** One subject's averages in the class, by student, for a period or the year. */
  @Get('classes/:id/averages')
  @ApiOkResponse({ schema: openApiSchema(ClassAveragesSchema) })
  averages(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classId) id: string,
    @Query(new ZodValidationPipe(ClassAveragesQuerySchema)) query: ClassAveragesQuery,
  ) {
    return this.statistics.averages(ctx, id, query.subjectId, query.from, query.to);
  }

  @Get('classes/:id/statistics/grades')
  @ApiOkResponse({ schema: openApiSchema(GradeStatsSchema) })
  grades(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classId) id: string,
    @Query('from', optionalDate) from?: string,
    @Query('to', optionalDate) to?: string,
  ) {
    return this.statistics.gradesOfClass(ctx, id, from, to);
  }

  @Get('statistics/school')
  @ApiOkResponse({ schema: openApiSchema(SchoolStatsSchema) })
  school(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.statistics.school(ctx, schoolYearId);
  }

  /** Per teacher: timetable hours on lesson days and how many are unsigned (default: this week). */
  @Get('statistics/unsigned-hours')
  @ApiOkResponse({ schema: openApiSchema(UnsignedHoursStatsSchema) })
  unsigned(
    @CurrentSchool() ctx: SchoolContext,
    @Query('from', optionalDate) from?: string,
    @Query('to', optionalDate) to?: string,
  ) {
    const end = to ?? todayInItaly();
    return this.statistics.unsignedHours(ctx, from ?? end, end);
  }
}
