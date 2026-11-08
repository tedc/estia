import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  PushSubscriptionsSchema,
  type RemovePushSubscription,
  RemovePushSubscriptionSchema,
  type SavePushSubscription,
  SavePushSubscriptionSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PushSubscriptionsService } from './push-subscriptions.service';

/** My browsers for the school's push notifications (NOT-3): every person, their own only. */
@ApiTags('notifications')
@Controller('me/push-subscriptions')
@UseGuards(SchoolContextGuard)
export class PushSubscriptionsController {
  constructor(private readonly push: PushSubscriptionsService) {}

  /** The VAPID public key to subscribe with (null: push is off) and my live browsers. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(PushSubscriptionsSchema) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.push.mine(ctx);
  }

  /** Saves this browser's subscription, as `PushSubscription.toJSON()` gives it. */
  @Post()
  save(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SavePushSubscriptionSchema)) body: SavePushSubscription,
  ) {
    return this.push.save(ctx, body);
  }

  /** This browser no longer wants the push notifications of the school. */
  @Post('remove')
  remove(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RemovePushSubscriptionSchema)) body: RemovePushSubscription,
  ) {
    return this.push.remove(ctx, body);
  }
}
