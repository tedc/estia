import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type NotificationPreference,
  NotificationPreferenceSchema,
  NotificationSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Controller('me')
@UseGuards(SchoolContextGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** Every kind × channel with the mode that applies (mine or the default). */
  @Get('notification-preferences')
  @ApiOkResponse({ schema: openApiSchema(z.array(NotificationPreferenceSchema)) })
  preferences(@CurrentSchool() ctx: SchoolContext) {
    return this.notifications.preferences(ctx);
  }

  @Post('notification-preferences')
  setPreference(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(NotificationPreferenceSchema)) body: NotificationPreference,
  ) {
    return this.notifications.setPreference(ctx, body);
  }

  /** My queued notifications, newest first (the last 200). */
  @Get('notifications')
  @ApiOkResponse({ schema: openApiSchema(z.array(NotificationSchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.notifications.mine(ctx);
  }
}
