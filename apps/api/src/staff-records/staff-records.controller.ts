import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddStaffDegree,
  AddStaffDegreeSchema,
  type CancelRequest,
  CancelRequestSchema,
  idOf,
  StaffRecordSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StaffRecordsService } from './staff-records.service';

@ApiTags('staff-records')
@Controller()
@UseGuards(SchoolContextGuard)
export class StaffRecordsController {
  constructor(private readonly records: StaffRecordsService) {}

  /** The personal file of a member of the personnel: the office, or the person. */
  @Get('staff-records/:userId')
  @ApiOkResponse({ schema: openApiSchema(StaffRecordSchema) })
  get(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', new ZodValidationPipe(idOf('user'))) userId: string,
  ) {
    return this.records.get(ctx, userId);
  }

  /** Opens the fascicolo personale in the protocol. */
  @Post('staff-records/:userId/file')
  openFile(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', new ZodValidationPipe(idOf('user'))) userId: string,
  ) {
    return this.records.openFile(ctx, userId);
  }

  @Post('staff-records/:userId/degrees')
  addDegree(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', new ZodValidationPipe(idOf('user'))) userId: string,
    @Body(new ZodValidationPipe(AddStaffDegreeSchema)) body: AddStaffDegree,
  ) {
    return this.records.addDegree(ctx, userId, body);
  }

  @Post('staff-degrees/:id/cancel')
  cancelDegree(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffDegree'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.records.cancelDegree(ctx, id, body);
  }

  @Post('staff-contracts/:id/cancel')
  cancelContract(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('staffContract'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.records.cancelContract(ctx, id, body);
  }
}
