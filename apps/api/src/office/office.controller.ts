import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type OfficeTodayQuery,
  OfficeTodayQuerySchema,
  OfficeTodaySchema,
} from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { OfficeService } from './office.service';

@ApiTags('office')
@Controller('office')
@UseGuards(SchoolContextGuard)
export class OfficeController {
  constructor(private readonly office: OfficeService) {}

  /** The office's day (cruscotto della segreteria), school-wide. */
  @Get('today')
  @ApiOkResponse({ schema: openApiSchema(OfficeTodaySchema) })
  today(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(OfficeTodayQuerySchema)) query: OfficeTodayQuery,
  ) {
    return this.office.today(ctx, query.date ?? todayInItaly(), query.olderThanDays);
  }
}
