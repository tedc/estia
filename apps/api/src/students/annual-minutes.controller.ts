import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  idOf,
  type SetStudentAnnualMinutes,
  SetStudentAnnualMinutesSchema,
  StudentAnnualMinutesSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StudentAnnualMinutesService } from './annual-minutes.service';

const studentId = new ZodValidationPipe(idOf('student'));

/** A student's own monte ore (TT-2): the administration sets it, with the reason and the act. */
@ApiTags('students')
@Controller('students')
@UseGuards(SchoolContextGuard)
export class StudentAnnualMinutesController {
  constructor(private readonly minutes: StudentAnnualMinutesService) {}

  @Get(':id/annual-minutes')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudentAnnualMinutesSchema)) })
  list(@CurrentSchool() ctx: SchoolContext, @Param('id', studentId) id: string) {
    return this.minutes.list(ctx, id);
  }

  @Post(':id/annual-minutes')
  set(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Body(new ZodValidationPipe(SetStudentAnnualMinutesSchema)) body: SetStudentAnnualMinutes,
  ) {
    return this.minutes.set(ctx, id, body);
  }

  @Post(':id/annual-minutes/:entryId/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Param('entryId', new ZodValidationPipe(idOf('studentAnnualMinutes'))) entryId: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.minutes.cancel(ctx, id, entryId, body);
  }
}
