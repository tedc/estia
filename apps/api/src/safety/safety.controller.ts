import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  ClockSchema,
  type CreateHealthNote,
  CreateHealthNoteSchema,
  DateSchema,
  EvacuationListSchema,
  HealthNoteSchema,
  idOf,
  SiteEvacuationListSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { clockInItaly, todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { SafetyService } from './safety.service';

const studentIdPipe = new ZodValidationPipe(idOf('student'));

@ApiTags('safety')
@Controller()
@UseGuards(SchoolContextGuard)
export class SafetyController {
  constructor(private readonly safety: SafetyService) {}

  /**
   * The evacuation list. Without parameters: now (today, the clock time, its hour from the bell
   * times). With `date`: also `slot`, or `time` to find it.
   */
  @Get('classes/:id/evacuation-list')
  @ApiOkResponse({ schema: openApiSchema(EvacuationListSchema) })
  evacuationList(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
    @Query('time', new ZodValidationPipe(ClockSchema.optional())) time?: string,
    @Query('slot', new ZodValidationPipe(z.coerce.number().int().min(1).max(12).optional()))
    slot?: number,
  ) {
    const now = date === undefined && time === undefined;
    return this.safety.evacuationList(
      ctx,
      id,
      date ?? todayInItaly(),
      time ?? (now ? clockInItaly() : null),
      slot ?? null,
    );
  }

  /** The evacuation list of every class of a plesso; same parameters as the class one. */
  @Get('campuses/:id/evacuation-list')
  @ApiOkResponse({ schema: openApiSchema(SiteEvacuationListSchema) })
  campusEvacuation(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('campus'))) id: string,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
    @Query('time', new ZodValidationPipe(ClockSchema.optional())) time?: string,
    @Query('slot', new ZodValidationPipe(z.coerce.number().int().min(1).max(12).optional()))
    slot?: number,
  ) {
    const now = date === undefined && time === undefined;
    return this.safety.evacuationOf(
      ctx,
      id,
      date ?? todayInItaly(),
      time ?? (now ? clockInItaly() : null),
      slot ?? null,
    );
  }

  /** The evacuation list of every class of the school. */
  @Get('evacuation-list')
  @ApiOkResponse({ schema: openApiSchema(SiteEvacuationListSchema) })
  schoolEvacuation(
    @CurrentSchool() ctx: SchoolContext,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
    @Query('time', new ZodValidationPipe(ClockSchema.optional())) time?: string,
    @Query('slot', new ZodValidationPipe(z.coerce.number().int().min(1).max(12).optional()))
    slot?: number,
  ) {
    const now = date === undefined && time === undefined;
    return this.safety.evacuationOf(
      ctx,
      null,
      date ?? todayInItaly(),
      time ?? (now ? clockInItaly() : null),
      slot ?? null,
    );
  }

  @Post('students/:id/health-notes')
  createHealthNote(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentIdPipe) id: string,
    @Body(new ZodValidationPipe(CreateHealthNoteSchema)) body: CreateHealthNote,
  ) {
    return this.safety.createHealthNote(ctx, id, body);
  }

  /** Restricted to the administration and the class teachers; every read is audited. */
  @Get('students/:id/health-notes')
  @ApiOkResponse({ schema: openApiSchema(z.array(HealthNoteSchema)) })
  healthNotes(@CurrentSchool() ctx: SchoolContext, @Param('id', studentIdPipe) id: string) {
    return this.safety.healthNotes(ctx, id);
  }

  @Post('health-notes/:id/cancel')
  cancelHealthNote(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('healthNote'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.safety.cancelHealthNote(ctx, id, body);
  }
}
