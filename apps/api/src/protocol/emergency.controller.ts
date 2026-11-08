import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ClosedEmergencyRegisterSchema,
  type CloseEmergencyRegister,
  CloseEmergencyRegisterSchema,
  CreatedResponseSchema,
  EmergencyRegisterSchema,
  idOf,
  type OpenEmergencyRegister,
  OpenEmergencyRegisterSchema,
  type RegisterEmergencyEntry,
  RegisterEmergencyEntrySchema,
  RegisteredEmergencyEntrySchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ProtocolEmergencyService } from './emergency.service';

const registerId = new ZodValidationPipe(idOf('emergencyRegister'));

/** The emergency protocol register (DPR 445/2000, art. 63). */
@ApiTags('protocol')
@Controller('protocol/emergency-registers')
@UseGuards(SchoolContextGuard)
export class ProtocolEmergencyController {
  constructor(private readonly emergency: ProtocolEmergencyService) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(EmergencyRegisterSchema)) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.emergency.list(ctx);
  }

  /** Authorised by who the school chooses (the principal until then), with the cause. */
  @Post()
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  open(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(OpenEmergencyRegisterSchema)) body: OpenEmergencyRegister,
  ) {
    return this.emergency.open(ctx, body);
  }

  @Get(':id')
  @ApiOkResponse({ schema: openApiSchema(EmergencyRegisterSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', registerId) id: string) {
    return this.emergency.get(ctx, id);
  }

  /** A document registered in emergency: the next emergency number. */
  @Post(':id/entries')
  @ApiOkResponse({ schema: openApiSchema(RegisteredEmergencyEntrySchema) })
  addEntry(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', registerId) id: string,
    @Body(new ZodValidationPipe(RegisterEmergencyEntrySchema)) body: RegisterEmergencyEntry,
  ) {
    return this.emergency.addEntry(ctx, id, body);
  }

  /** The end of the interruption: the entries go to the ordinary register, in order. */
  @Post(':id/close')
  @ApiOkResponse({ schema: openApiSchema(ClosedEmergencyRegisterSchema) })
  close(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', registerId) id: string,
    @Body(new ZodValidationPipe(CloseEmergencyRegisterSchema)) body: CloseEmergencyRegister,
  ) {
    return this.emergency.close(ctx, id, body);
  }
}
