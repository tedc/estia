import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateStaffAssignment,
  CreateStaffAssignmentSchema,
  idOf,
  OrganigramSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { OrganizationService } from './organization.service';

@ApiTags('organization')
@Controller()
@UseGuards(SchoolContextGuard)
export class OrganizationController {
  constructor(private readonly organization: OrganizationService) {}

  /** An assignment of the organigram (incarico), recorded by the presidenza. */
  @Post('staff-assignments')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStaffAssignmentSchema)) body: CreateStaffAssignment,
  ) {
    return this.organization.create(ctx, body);
  }

  @Post('staff-assignments/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffAssignment'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.organization.cancel(ctx, id, body);
  }

  /** The organigram of a school year, for the whole staff. */
  @Get('organigram')
  @ApiOkResponse({ schema: openApiSchema(OrganigramSchema) })
  organigram(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.organization.organigram(ctx, schoolYearId);
  }
}
