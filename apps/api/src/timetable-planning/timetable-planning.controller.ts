import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  idOf,
  type SaveTeacherTerms,
  SaveTeacherTermsSchema,
  type SaveTeachingLoad,
  SaveTeachingLoadSchema,
  type SaveTimetableSettings,
  SaveTimetableSettingsSchema,
  TimetablePlanningSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TimetablePlanningService } from './timetable-planning.service';

@ApiTags('timetable-generator')
@Controller('timetable-generator')
@UseGuards(SchoolContextGuard)
export class TimetablePlanningController {
  constructor(private readonly planning: TimetablePlanningService) {}

  /** Everything the generator needs for a year: week, loads of the posts, teachers, rooms. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(TimetablePlanningSchema) })
  get(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.planning.planning(ctx, schoolYearId);
  }

  /** The school week of the year: days, morning and afternoon hours, kind of school, wishes. */
  @Post('settings')
  saveSettings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SaveTimetableSettingsSchema)) body: SaveTimetableSettings,
  ) {
    return this.planning.saveSettings(ctx, body);
  }

  /** Weekly hours, block and rooms of a teaching post. */
  @Post('loads/:teachingId')
  saveLoad(
    @CurrentSchool() ctx: SchoolContext,
    @Param('teachingId', new ZodValidationPipe(idOf('teaching'))) teachingId: string,
    @Body(new ZodValidationPipe(SaveTeachingLoadSchema)) body: SaveTeachingLoad,
  ) {
    return this.planning.saveLoad(ctx, teachingId, body);
  }

  /** Hours away (hard) and wishes of a teacher for the year. */
  @Post('teachers/:userId')
  saveTeacherTerms(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', new ZodValidationPipe(idOf('user'))) userId: string,
    @Body(new ZodValidationPipe(SaveTeacherTermsSchema)) body: SaveTeacherTerms,
  ) {
    return this.planning.saveTeacherTerms(ctx, userId, body);
  }
}
