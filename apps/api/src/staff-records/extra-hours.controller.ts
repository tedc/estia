import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type ExtraHoursQuery,
  ExtraHoursQuerySchema,
  ExtraHoursReportSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ExtraHoursService, extraHoursCsv } from './extra-hours.service';

@ApiTags('staff-records')
@Controller('staff-extra-hours')
@UseGuards(SchoolContextGuard)
export class ExtraHoursController {
  constructor(private readonly extraHours: ExtraHoursService) {}

  /** Extra hours by teacher and month (PERS-14): the office, or the teacher for their own. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(ExtraHoursReportSchema) })
  report(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(ExtraHoursQuerySchema)) query: ExtraHoursQuery,
  ) {
    return this.extraHours.report(ctx, query);
  }

  @Get('csv')
  async csv(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(ExtraHoursQuerySchema)) query: ExtraHoursQuery,
    @Res() reply: FastifyReply,
  ) {
    const csv = extraHoursCsv(await this.extraHours.report(ctx, query));
    await reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header(
        'content-disposition',
        `attachment; filename="ore-eccedenti-${query.from}-${query.to}.csv"`,
      )
      .header('cache-control', 'private, no-store')
      .send(csv);
  }
}
