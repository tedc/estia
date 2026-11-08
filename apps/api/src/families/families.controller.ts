import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreatePickupDelegation,
  CreatePickupDelegationSchema,
  DateSchema,
  type DenyGuardianAccess,
  DenyGuardianAccessSchema,
  type GuardianConsent,
  GuardianConsentSchema,
  GuardianConsentStateSchema,
  type GuardianSettings,
  GuardianSettingsSchema,
  idOf,
  PickupDelegationSchema,
  StudentGuardiansSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { FamiliesService } from './families.service';

const studentId = new ZodValidationPipe(idOf('student'));
const guardianshipId = new ZodValidationPipe(idOf('guardianship'));

@ApiTags('families')
@Controller()
@UseGuards(SchoolContextGuard)
export class FamiliesController {
  constructor(private readonly families: FamiliesService) {}

  /** What the guardians of a student of age still see and do, as in force. */
  @Get('school/guardian-settings')
  @ApiOkResponse({ schema: openApiSchema(GuardianSettingsSchema) })
  getSettings(@CurrentSchool() ctx: SchoolContext) {
    return this.families.settings(ctx);
  }

  /** What the guardians of a student of age still see and do: the presidenza decides. */
  @Post('school/guardian-settings')
  settings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(GuardianSettingsSchema)) body: GuardianSettings,
  ) {
    return this.families.updateSettings(ctx, body);
  }

  @Get('students/:id/guardians')
  @ApiOkResponse({ schema: openApiSchema(StudentGuardiansSchema) })
  guardians(@CurrentSchool() ctx: SchoolContext, @Param('id', studentId) id: string) {
    return this.families.guardians(ctx, id);
  }

  /** The student of age: the school's rule, their choice in force and the earlier ones. */
  @Get('students/:id/guardian-consent')
  @ApiOkResponse({ schema: openApiSchema(GuardianConsentStateSchema) })
  consent(@CurrentSchool() ctx: SchoolContext, @Param('id', studentId) id: string) {
    return this.families.consentState(ctx, id);
  }

  /** The student of age chooses, area by area, what their guardians still see. */
  @Post('students/:id/guardian-consent')
  choose(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Body(new ZodValidationPipe(GuardianConsentSchema)) body: GuardianConsent,
  ) {
    return this.families.chooseConsent(ctx, id, body);
  }

  /** A court decision: the guardian sees nothing and is not shown. */
  @Post('guardianships/:id/deny-access')
  deny(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', guardianshipId) id: string,
    @Body(new ZodValidationPipe(DenyGuardianAccessSchema)) body: DenyGuardianAccess,
  ) {
    return this.families.denyAccess(ctx, id, body);
  }

  @Post('guardianships/:id/restore-access')
  restore(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', guardianshipId) id: string,
    @Body(new ZodValidationPipe(DenyGuardianAccessSchema)) body: DenyGuardianAccess,
  ) {
    return this.families.restoreAccess(ctx, id, body);
  }

  @Get('students/:id/pickup-delegations')
  @ApiOkResponse({ schema: openApiSchema(z.array(PickupDelegationSchema)) })
  delegations(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Query('on', new ZodValidationPipe(DateSchema.optional())) on?: string,
  ) {
    return this.families.delegations(ctx, id, on);
  }

  @Post('students/:id/pickup-delegations')
  delegate(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studentId) id: string,
    @Body(new ZodValidationPipe(CreatePickupDelegationSchema)) body: CreatePickupDelegation,
  ) {
    return this.families.createDelegation(ctx, id, body);
  }

  @Post('pickup-delegations/:id/cancel')
  cancelDelegation(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('pickupDelegation'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.families.cancelDelegation(ctx, id, body);
  }
}
