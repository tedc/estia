import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type SaveSchoolNotificationDefaults,
  SaveSchoolNotificationDefaultsSchema,
  SchoolNotificationDefaultSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { SchoolNotificationDefaultsService } from './school-notification-defaults.service';

/** The school's modes of notification for whoever has not chosen: read by the staff. */
@ApiTags('notifications')
@Controller('school/notification-defaults')
@UseGuards(SchoolContextGuard)
export class SchoolNotificationDefaultsController {
  constructor(private readonly defaults: SchoolNotificationDefaultsService) {}

  /** Every kind × channel with the school's mode and the register's suggestion. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(SchoolNotificationDefaultSchema)) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.defaults.list(ctx);
  }

  /** Changed by the presidenza; the kinds and channels left out stay as they are. */
  @Post()
  save(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SaveSchoolNotificationDefaultsSchema))
    body: SaveSchoolNotificationDefaults,
  ) {
    return this.defaults.save(ctx, body);
  }
}
