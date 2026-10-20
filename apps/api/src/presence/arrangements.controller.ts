import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type CreateExemption,
  CreateExemptionSchema,
  type CreateReligionChoice,
  CreateReligionChoiceSchema,
  type CreateStandingPermission,
  CreateStandingPermissionSchema,
  ExemptionSchema,
  idOf,
  ReligionChoiceSchema,
  StandingPermissionSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ArrangementsService } from './arrangements.service';

const cancelPipe = new ZodValidationPipe(CancelRequestSchema);
const studentIdPipe = new ZodValidationPipe(idOf('student'));

@ApiTags('presence')
@Controller()
@UseGuards(SchoolContextGuard)
export class ArrangementsController {
  constructor(private readonly arrangements: ArrangementsService) {}

  @Post('religion-choices')
  createReligionChoice(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateReligionChoiceSchema)) body: CreateReligionChoice,
  ) {
    return this.arrangements.createReligionChoice(ctx, body);
  }

  @Post('religion-choices/:id/cancel')
  cancelReligionChoice(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('religionChoice'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.arrangements.cancelReligionChoice(ctx, id, body);
  }

  @Get('classes/:id/religion-choices')
  @ApiOkResponse({ schema: openApiSchema(z.array(ReligionChoiceSchema)) })
  classReligionChoices(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.arrangements.classReligionChoices(ctx, id);
  }

  @Post('exemptions')
  createExemption(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateExemptionSchema)) body: CreateExemption,
  ) {
    return this.arrangements.createExemption(ctx, body);
  }

  @Post('exemptions/:id/cancel')
  cancelExemption(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('exemption'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.arrangements.cancelExemption(ctx, id, body);
  }

  @Get('students/:id/exemptions')
  @ApiOkResponse({ schema: openApiSchema(z.array(ExemptionSchema)) })
  studentExemptions(@CurrentSchool() ctx: SchoolContext, @Param('id', studentIdPipe) id: string) {
    return this.arrangements.studentExemptions(ctx, id);
  }

  @Post('standing-permissions')
  createPermission(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStandingPermissionSchema)) body: CreateStandingPermission,
  ) {
    return this.arrangements.createPermission(ctx, body);
  }

  @Post('standing-permissions/:id/cancel')
  cancelPermission(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('standingPermission'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.arrangements.cancelPermission(ctx, id, body);
  }

  @Get('students/:id/standing-permissions')
  @ApiOkResponse({ schema: openApiSchema(z.array(StandingPermissionSchema)) })
  studentPermissions(@CurrentSchool() ctx: SchoolContext, @Param('id', studentIdPipe) id: string) {
    return this.arrangements.studentPermissions(ctx, id);
  }
}
