import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AcceptEarlyExitRequest,
  AcceptEarlyExitRequestSchema,
  type CancelRequest,
  CancelRequestSchema,
  type CreateEarlyExitRequest,
  CreateEarlyExitRequestSchema,
  type CreatePaperPickupDelegation,
  CreatePaperPickupDelegationSchema,
  type CreateStandingPermissionRequest,
  CreateStandingPermissionRequestSchema,
  DateSchema,
  EarlyExitRequestSchema,
  FamilyActSettingsSchema,
  type GrantStandingPermissionRequest,
  GrantStandingPermissionRequestSchema,
  idOf,
  type RefuseRequest,
  RefuseRequestSchema,
  StandingPermissionRequestSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { FamilyRequestsService } from './family-requests.service';

const studentId = new ZodValidationPipe(idOf('student'));
const permissionRequestId = new ZodValidationPipe(idOf('standingPermissionRequest'));
const exitRequestId = new ZodValidationPipe(idOf('earlyExitRequest'));
const cancelPipe = new ZodValidationPipe(CancelRequestSchema);
const refusePipe = new ZodValidationPipe(RefuseRequestSchema);

/**
 * Delegations, standing permissions and early exits of the family, on paper or in the register
 * as the school chooses (HYB-5).
 */
@ApiTags('families')
@Controller()
@UseGuards(SchoolContextGuard)
export class FamilyRequestsController {
  constructor(private readonly requests: FamilyRequestsService) {}

  /** The school's choice, readable by the family too: which forms the school takes. */
  @Get('students/:id/family-act-settings')
  @ApiOkResponse({ schema: openApiSchema(FamilyActSettingsSchema) })
  settings(@CurrentSchool() ctx: SchoolContext, @Param('id', studentId) id: string) {
    return this.requests.settingsFor(ctx, id);
  }

  /** The office records a signed paper delegation, with who signed it and when. */
  @Post('students/:id/pickup-delegations/paper')
  recordPaperDelegation(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Body(new ZodValidationPipe(CreatePaperPickupDelegationSchema))
    body: CreatePaperPickupDelegation,
  ) {
    return this.requests.recordPaperDelegation(ctx, id, body);
  }

  @Post('students/:id/standing-permission-requests')
  requestPermission(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Body(new ZodValidationPipe(CreateStandingPermissionRequestSchema))
    body: CreateStandingPermissionRequest,
  ) {
    return this.requests.requestPermission(ctx, id, body);
  }

  @Get('students/:id/standing-permission-requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(StandingPermissionRequestSchema)) })
  studentPermissionRequests(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
  ) {
    return this.requests.studentPermissionRequests(ctx, id);
  }

  /** The requests waiting for the presidenza. */
  @Get('standing-permission-requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(StandingPermissionRequestSchema)) })
  pendingPermissionRequests(@CurrentSchool() ctx: SchoolContext) {
    return this.requests.pendingPermissionRequests(ctx);
  }

  /** Answers the id of the standing permission made from the request. */
  @Post('standing-permission-requests/:id/grant')
  grantPermission(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', permissionRequestId) id: string,
    @Body(new ZodValidationPipe(GrantStandingPermissionRequestSchema))
    body: GrantStandingPermissionRequest,
  ) {
    return this.requests.grantPermission(ctx, id, body);
  }

  @Post('standing-permission-requests/:id/refuse')
  refusePermission(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', permissionRequestId) id: string,
    @Body(refusePipe) body: RefuseRequest,
  ) {
    return this.requests.refusePermission(ctx, id, body);
  }

  @Post('standing-permission-requests/:id/cancel')
  cancelPermissionRequest(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', permissionRequestId) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.requests.cancelPermissionRequest(ctx, id, body);
  }

  @Post('students/:id/early-exit-requests')
  requestEarlyExit(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Body(new ZodValidationPipe(CreateEarlyExitRequestSchema)) body: CreateEarlyExitRequest,
  ) {
    return this.requests.requestEarlyExit(ctx, id, body);
  }

  @Get('students/:id/early-exit-requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(EarlyExitRequestSchema)) })
  studentExitRequests(@CurrentSchool() ctx: SchoolContext, @Param('id', studentId) id: string) {
    return this.requests.studentExitRequests(ctx, id);
  }

  /** The early exits asked for a class on a day, for the register of the class. */
  @Get('classes/:id/early-exit-requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(EarlyExitRequestSchema)) })
  classExitRequests(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('date', new ZodValidationPipe(DateSchema)) date: string,
  ) {
    return this.requests.classExitRequests(ctx, id, date);
  }

  @Post('early-exit-requests/:id/accept')
  acceptExit(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', exitRequestId) id: string,
    @Body(new ZodValidationPipe(AcceptEarlyExitRequestSchema)) body: AcceptEarlyExitRequest,
  ) {
    return this.requests.acceptExit(ctx, id, body);
  }

  @Post('early-exit-requests/:id/refuse')
  refuseExit(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', exitRequestId) id: string,
    @Body(refusePipe) body: RefuseRequest,
  ) {
    return this.requests.refuseExit(ctx, id, body);
  }

  @Post('early-exit-requests/:id/cancel')
  cancelExitRequest(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', exitRequestId) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.requests.cancelExitRequest(ctx, id, body);
  }
}
