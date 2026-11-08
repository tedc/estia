import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  BookedResourceSchema,
  type BookResource,
  BookResourceSchema,
  type CancelRequest,
  CancelRequestSchema,
  type CreateResource,
  CreateResourceSchema,
  idOf,
  PendingBookingSchema,
  type RejectBooking,
  RejectBookingSchema,
  type ResourceApproval,
  ResourceApprovalSchema,
  ResourceBookingSchema,
  ResourceSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { badRequest } from '../common/api-errors';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ResourcesService } from './resources.service';

const resourceId = new ZodValidationPipe(idOf('resource'));
const instant = new ZodValidationPipe(z.iso.datetime({ offset: true }).optional());
const bookingId = new ZodValidationPipe(idOf('resourceBooking'));

@ApiTags('resources')
@Controller()
@UseGuards(SchoolContextGuard)
export class ResourcesController {
  constructor(private readonly resources: ResourcesService) {}

  @Post('resources')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateResourceSchema)) body: CreateResource,
  ) {
    return this.resources.create(ctx, body);
  }

  @Get('resources')
  @ApiOkResponse({ schema: openApiSchema(z.array(ResourceSchema)) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.resources.list(ctx);
  }

  /** Whether the bookings of the resource wait for approval (the administration). */
  @Post('resources/:id/approval')
  setApproval(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', resourceId) id: string,
    @Body(new ZodValidationPipe(ResourceApprovalSchema)) body: ResourceApproval,
  ) {
    return this.resources.setApproval(ctx, id, body);
  }

  /**
   * Overlapping bookings are refused by the database: 409 `overlaps`; a lesson of the timetable
   * in the resource: 409 `resource_in_timetable`. With `repeat`, every week or none.
   */
  @Post('resources/:id/bookings')
  @ApiCreatedResponse({ schema: openApiSchema(BookedResourceSchema) })
  book(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', resourceId) id: string,
    @Body(new ZodValidationPipe(BookResourceSchema)) body: BookResource,
  ) {
    return this.resources.book(ctx, id, body);
  }

  @Get('resources/:id/bookings')
  @ApiOkResponse({ schema: openApiSchema(z.array(ResourceBookingSchema)) })
  bookings(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', resourceId) id: string,
    @Query('from', instant) from: string | undefined,
    @Query('to', instant) to: string | undefined,
  ) {
    // Without `from`, from now on; without `to`, all the next ones.
    const start = from ? new Date(from) : new Date();
    const end = to ? new Date(to) : null;
    if (end && end <= start) throw badRequest('invalid_range', '`from` deve precedere `to`.');
    return this.resources.bookings(ctx, id, start, end);
  }

  /** The bookings waiting for approval, for who approves them. */
  @Get('resource-bookings/pending')
  @ApiOkResponse({ schema: openApiSchema(z.array(PendingBookingSchema)) })
  pending(@CurrentSchool() ctx: SchoolContext) {
    return this.resources.pendingBookings(ctx);
  }

  @Post('resource-bookings/:id/approve')
  approve(@CurrentSchool() ctx: SchoolContext, @Param('id', bookingId) id: string) {
    return this.resources.approve(ctx, id);
  }

  @Post('resource-bookings/:id/reject')
  reject(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', bookingId) id: string,
    @Body(new ZodValidationPipe(RejectBookingSchema)) body: RejectBooking,
  ) {
    return this.resources.reject(ctx, id, body);
  }

  @Post('resource-bookings/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', bookingId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.resources.cancel(ctx, id, body);
  }
}
