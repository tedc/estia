import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { DateSchema, TodayResponseSchema } from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TodayService } from './today.service';

@ApiTags('me')
@Controller('me')
@UseGuards(SchoolContextGuard)
export class TodayController {
  constructor(private readonly todayService: TodayService) {}

  /**
   * What the signed-in teacher still has to do today (or on `date`), in the school of
   * X-School-Id.
   */
  @Get('today')
  @ApiOkResponse({ schema: openApiSchema(TodayResponseSchema) })
  getToday(
    @CurrentSchool() ctx: SchoolContext,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
  ) {
    return this.todayService.today(ctx, date);
  }
}
