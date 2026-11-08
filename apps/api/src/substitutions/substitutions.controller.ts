import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateSubstitution,
  CreateSubstitutionSchema,
  DateSchema,
  idOf,
  type OpenSubstitutionSheet,
  OpenSubstitutionSheetSchema,
  SubstitutionSchema,
  SubstitutionSheetSchema,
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

  /** «Firmato sul foglio»: the office records the paper signature in the register (SUB-7). */
  @Post('substitutions/:id/paper-signature')
  markPaperSigned(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('substitution'))) id: string,
  ) {
    return this.substitutions.markPaperSigned(ctx, id);
  }

  @Post('substitutions/:id/paper-signature/cancel')
  cancelPaperSigned(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('substitution'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.substitutions.cancelPaperSigned(ctx, id, body);
  }

  /** The day's signature sheet, to attach its signed paper scanned; id null = none yet. */
  @Get('substitution-sheets')
  @ApiOkResponse({ schema: openApiSchema(SubstitutionSheetSchema) })
  sheet(
    @CurrentSchool() ctx: SchoolContext,
    @Query('date', new ZodValidationPipe(DateSchema)) date: string,
  ) {
    return this.substitutions.sheet(ctx, date);
  }

  @Post('substitution-sheets')
  openSheet(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(OpenSubstitutionSheetSchema)) body: OpenSubstitutionSheet,
  ) {
    return this.substitutions.openSheet(ctx, body.date);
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
