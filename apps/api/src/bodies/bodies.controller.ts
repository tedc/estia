import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddBodyMember,
  AddBodyMemberSchema,
  BodyMeetingSchema,
  BodyMemberSchema,
  BodySchema,
  type CancelRequest,
  CancelRequestSchema,
  type ConveneMeeting,
  ConveneMeetingSchema,
  type CreateBody,
  CreateBodySchema,
  type CreateMeetingMinutes,
  CreateMeetingMinutesSchema,
  idOf,
  type RecordAttendance,
  RecordAttendanceSchema,
  type RecordElection,
  RecordElectionSchema,
  RepresentativeSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { BodiesService } from './bodies.service';

const bodyId = new ZodValidationPipe(idOf('collegialBody'));
const meetingId = new ZodValidationPipe(idOf('bodyMeeting'));
const cancelBody = new ZodValidationPipe(CancelRequestSchema);

@ApiTags('bodies')
@Controller()
@UseGuards(SchoolContextGuard)
export class BodiesController {
  constructor(private readonly bodies: BodiesService) {}

  @Post('bodies')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateBodySchema)) body: CreateBody,
  ) {
    return this.bodies.create(ctx, body);
  }

  @Get('bodies')
  @ApiOkResponse({ schema: openApiSchema(z.array(BodySchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear').optional()))
    schoolYearId?: string,
  ) {
    return this.bodies.list(ctx, schoolYearId);
  }

  @Get('bodies/:id/members')
  @ApiOkResponse({ schema: openApiSchema(z.array(BodyMemberSchema)) })
  members(@CurrentSchool() ctx: SchoolContext, @Param('id', bodyId) id: string) {
    return this.bodies.members(ctx, id);
  }

  @Post('bodies/:id/members')
  addMember(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', bodyId) id: string,
    @Body(new ZodValidationPipe(AddBodyMemberSchema)) body: AddBodyMember,
  ) {
    return this.bodies.addMember(ctx, id, body);
  }

  @Post('body-members/:id/cancel')
  removeMember(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('bodyMember'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.bodies.removeMember(ctx, id, body);
  }

  /** A convocation: notice and agenda checked, members invited and notified. */
  @Post('bodies/:id/meetings')
  convene(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', bodyId) id: string,
    @Body(new ZodValidationPipe(ConveneMeetingSchema)) body: ConveneMeeting,
  ) {
    return this.bodies.convene(ctx, id, body);
  }

  @Get('bodies/:id/meetings')
  @ApiOkResponse({ schema: openApiSchema(z.array(BodyMeetingSchema)) })
  meetings(@CurrentSchool() ctx: SchoolContext, @Param('id', bodyId) id: string) {
    return this.bodies.meetings(ctx, id);
  }

  @Get('body-meetings/:id')
  @ApiOkResponse({ schema: openApiSchema(BodyMeetingSchema) })
  getMeeting(@CurrentSchool() ctx: SchoolContext, @Param('id', meetingId) id: string) {
    return this.bodies.getMeeting(ctx, id);
  }

  @Post('body-meetings/:id/cancel')
  cancelMeeting(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.bodies.cancelMeeting(ctx, id, body);
  }

  @Post('body-meetings/:id/attendance')
  attendance(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Body(new ZodValidationPipe(RecordAttendanceSchema)) body: RecordAttendance,
  ) {
    return this.bodies.recordAttendance(ctx, id, body);
  }

  @Post('body-meetings/:id/minutes')
  addMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Body(new ZodValidationPipe(CreateMeetingMinutesSchema)) body: CreateMeetingMinutes,
  ) {
    return this.bodies.addMinutes(ctx, id, body);
  }

  @Post('body-meetings/:id/minutes/:version/approve')
  approveMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Param('version', new ZodValidationPipe(z.coerce.number().int().min(1).max(999)))
    version: number,
  ) {
    return this.bodies.approveMinutes(ctx, id, version);
  }

  /** Results only: candidates, votes, the elected (no online voting). */
  @Post('elections')
  recordElection(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RecordElectionSchema)) body: RecordElection,
  ) {
    return this.bodies.recordElection(ctx, body);
  }

  @Post('elections/:id/cancel')
  cancelElection(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('election'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.bodies.cancelElection(ctx, id, body);
  }

  @Get('representatives')
  @ApiOkResponse({ schema: openApiSchema(z.array(RepresentativeSchema)) })
  representatives(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
    @Query('classGroupId', new ZodValidationPipe(idOf('classGroup').optional()))
    classGroupId?: string,
  ) {
    return this.bodies.representatives(ctx, schoolYearId, classGroupId);
  }
}
