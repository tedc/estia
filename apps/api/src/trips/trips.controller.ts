import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddTripCompanion,
  AddTripCompanionSchema,
  type AddTripParticipant,
  AddTripParticipantSchema,
  type AskTripAuthorisation,
  AskTripAuthorisationSchema,
  type CancelRequest,
  CancelRequestSchema,
  CompanionHoursSchema,
  type CreateFieldTrip,
  CreateFieldTripSchema,
  FieldTripSchema,
  FieldTripSummarySchema,
  idOf,
  type RecordCompanionHours,
  RecordCompanionHoursSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TripsService } from './trips.service';

const tripId = new ZodValidationPipe(idOf('fieldTrip'));
const cancelBody = new ZodValidationPipe(CancelRequestSchema);

@ApiTags('trips')
@Controller()
@UseGuards(SchoolContextGuard)
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Post('field-trips')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateFieldTripSchema)) body: CreateFieldTrip,
  ) {
    return this.trips.create(ctx, body);
  }

  @Get('field-trips/:id')
  @ApiOkResponse({ schema: openApiSchema(FieldTripSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', tripId) id: string) {
    return this.trips.get(ctx, id);
  }

  @Get('classes/:id/field-trips')
  @ApiOkResponse({ schema: openApiSchema(z.array(FieldTripSummarySchema)) })
  forClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.trips.forClass(ctx, id);
  }

  @Post('field-trips/:id/participants')
  addParticipant(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', tripId) id: string,
    @Body(new ZodValidationPipe(AddTripParticipantSchema)) body: AddTripParticipant,
  ) {
    return this.trips.addParticipant(ctx, id, body);
  }

  @Post('trip-participants/:id/cancel')
  removeParticipant(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('tripParticipant'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.trips.removeParticipant(ctx, id, body);
  }

  @Post('field-trips/:id/companions')
  addCompanion(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', tripId) id: string,
    @Body(new ZodValidationPipe(AddTripCompanionSchema)) body: AddTripCompanion,
  ) {
    return this.trips.addCompanion(ctx, id, body);
  }

  @Post('trip-companions/:id/cancel')
  removeCompanion(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('tripCompanion'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.trips.removeCompanion(ctx, id, body);
  }

  /** The families' authorisation, as a consent form to the participants. */
  @Post('field-trips/:id/authorisation')
  askAuthorisation(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', tripId) id: string,
    @Body(new ZodValidationPipe(AskTripAuthorisationSchema)) body: AskTripAuthorisation,
  ) {
    return this.trips.askAuthorisation(ctx, id, body);
  }

  @Post('field-trips/:id/approve')
  approve(@CurrentSchool() ctx: SchoolContext, @Param('id', tripId) id: string) {
    return this.trips.approve(ctx, id);
  }

  @Post('field-trips/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', tripId) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.trips.cancel(ctx, id, body);
  }

  /** Hours an accompanying teacher worked outside the timetable on a day of the trip. */
  @Post('trip-companions/:id/hours')
  recordCompanionHours(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('tripCompanion'))) id: string,
    @Body(new ZodValidationPipe(RecordCompanionHoursSchema)) body: RecordCompanionHours,
  ) {
    return this.trips.recordCompanionHours(ctx, id, body);
  }

  @Get('field-trips/:id/companion-hours')
  @ApiOkResponse({ schema: openApiSchema(CompanionHoursSchema) })
  companionHours(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('fieldTrip'))) id: string,
  ) {
    return this.trips.companionHours(ctx, id);
  }
}
