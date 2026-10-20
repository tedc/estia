import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { TodayResponseSchema } from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TodayService } from './today.service';

@ApiTags('me')
@Controller('me')
@UseGuards(SchoolContextGuard)
export class TodayController {
  constructor(private readonly todayService: TodayService) {}

  /** What the signed-in teacher still has to do today, in the school of X-School-Id. */
  @Get('today')
  @ApiOkResponse({ schema: openApiSchema(TodayResponseSchema) })
  getToday(@CurrentSchool() ctx: SchoolContext) {
    return this.todayService.today(ctx);
  }
}
