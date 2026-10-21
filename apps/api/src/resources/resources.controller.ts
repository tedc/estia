import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type BookResource,
  BookResourceSchema,
  type CancelRequest,
  CancelRequestSchema,
  type CreateResource,
  CreateResourceSchema,
  idOf,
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
const instant = new ZodValidationPipe(z.iso.datetime({ offset: true }));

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

  /** Overlapping bookings are refused by the database: 409 `overlaps`. */
  @Post('resources/:id/bookings')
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
    @Query('from', instant) from: string,
    @Query('to', instant) to: string,
  ) {
    if (to <= from) throw badRequest('invalid_range', '`from` deve precedere `to`.');
    return this.resources.bookings(ctx, id, new Date(from), new Date(to));
  }

  @Post('resource-bookings/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('resourceBooking'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.resources.cancel(ctx, id, body);
  }
}
