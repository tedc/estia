import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CompensationBudgetSchema,
  type CreateCompensationFund,
  CreateCompensationFundSchema,
  type CreateCompensationLine,
  CreateCompensationLineSchema,
  type CreateCompensationVariation,
  CreateCompensationVariationSchema,
  idOf,
  type SetLineReportSources,
  SetLineReportSourcesSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CompensationService } from './compensation.service';

@ApiTags('compensation')
@Controller('compensation')
@UseGuards(SchoolContextGuard)
export class CompensationController {
  constructor(private readonly compensation: CompensationService) {}

  /** The MOF budget of a school year, with what is split and what is left, for the DSGA and DS. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(CompensationBudgetSchema) })
  budget(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.compensation.budget(ctx, schoolYearId);
  }

  /** An allocation of the MOF, gross for the employee. */
  @Post('funds')
  createFund(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateCompensationFundSchema)) body: CreateCompensationFund,
  ) {
    return this.compensation.createFund(ctx, body);
  }

  @Post('funds/:id/cancel')
  cancelFund(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('compensationFund'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.compensation.cancelFund(ctx, id, body);
  }

  /** A motivated variation of an allocation. */
  @Post('funds/:id/variations')
  createVariation(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('compensationFund'))) id: string,
    @Body(new ZodValidationPipe(CreateCompensationVariationSchema))
    body: CreateCompensationVariation,
  ) {
    return this.compensation.createVariation(ctx, id, body);
  }

  @Post('variations/:id/cancel')
  cancelVariation(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('compensationVariation'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.compensation.cancelVariation(ctx, id, body);
  }

  /** A line of the integrative bargaining on an allocation. */
  @Post('funds/:id/lines')
  createLine(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('compensationFund'))) id: string,
    @Body(new ZodValidationPipe(CreateCompensationLineSchema)) body: CreateCompensationLine,
  ) {
    return this.compensation.createLine(ctx, id, body);
  }

  /** What the register knows that the line pays: the report of its appointments is proposed. */
  @Post('lines/:id/report-sources')
  setLineReportSources(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('compensationLine'))) id: string,
    @Body(new ZodValidationPipe(SetLineReportSourcesSchema)) body: SetLineReportSources,
  ) {
    return this.compensation.setLineReportSources(ctx, id, body);
  }

  @Post('lines/:id/cancel')
  cancelLine(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('compensationLine'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.compensation.cancelLine(ctx, id, body);
  }
}
