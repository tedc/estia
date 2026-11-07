import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateSubstitution,
  CreateSubstitutionSchema,
  DateSchema,
  idOf,
  SubstitutionSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { dateRange } from '../common/dates';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { SubstitutionsService } from './substitutions.service';

const optionalDatePipe = new ZodValidationPipe(DateSchema.optional());

@ApiTags('substitutions')
@Controller()
@UseGuards(SchoolContextGuard)
export class SubstitutionsController {
  constructor(private readonly substitutions: SubstitutionsService) {}

  @Post('substitutions')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateSubstitutionSchema)) body: CreateSubstitution,
  ) {
    return this.substitutions.create(ctx, body);
  }

  @Post('substitutions/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('substitution'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.substitutions.cancel(ctx, id, body);
  }

  /** The substitute has seen it (presa visione): the presidenza knows whom to call. */
  @Post('substitutions/:id/seen')
  acknowledge(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('substitution'))) id: string,
  ) {
    return this.substitutions.acknowledge(ctx, id);
  }

  /** Substitutions in a class; by default today. */
  @Get('classes/:id/substitutions')
  @ApiOkResponse({ schema: openApiSchema(z.array(SubstitutionSchema)) })
  forClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = dateRange(from, to);
    return this.substitutions.forClass(ctx, id, range.from, range.to);
  }

  /** The hours the signed-in teacher covers; by default today. */
  @Get('me/substitutions')
  @ApiOkResponse({ schema: openApiSchema(z.array(SubstitutionSchema)) })
  mine(
    @CurrentSchool() ctx: SchoolContext,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = dateRange(from, to);
    return this.substitutions.mine(ctx, range.from, range.to);
  }
}
