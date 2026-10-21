import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type ChangeClass,
  ChangeClassSchema,
  EnrollmentHistorySchema,
  ImportPreviewSchema,
  type ImportRequest,
  ImportRequestSchema,
  ImportResultSchema,
  idOf,
  RolloverPlanSchema,
  type RolloverRequest,
  RolloverRequestSchema,
  RolloverResultSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { SecretariatService } from './secretariat.service';

const yearId = new ZodValidationPipe(idOf('schoolYear'));

@ApiTags('secretariat')
@Controller()
@UseGuards(SchoolContextGuard)
export class SecretariatController {
  constructor(private readonly secretariat: SecretariatService) {}

  /** Mid-year class change: the history keeps both enrollments. */
  @Post('enrollments/:id/class-change')
  changeClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('enrollment'))) id: string,
    @Body(new ZodValidationPipe(ChangeClassSchema)) body: ChangeClass,
  ) {
    return this.secretariat.changeClass(ctx, id, body);
  }

  @Get('students/:id/enrollments')
  @ApiOkResponse({ schema: openApiSchema(EnrollmentHistorySchema) })
  history(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.secretariat.history(ctx, id);
  }

  /** What the passage to the next year would do, without doing it. */
  @Post('school-years/:id/rollover/preview')
  @ApiOkResponse({ schema: openApiSchema(RolloverPlanSchema) })
  rolloverPreview(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', yearId) id: string,
    @Body(new ZodValidationPipe(RolloverRequestSchema)) body: RolloverRequest,
  ) {
    return this.secretariat.rolloverPreview(ctx, id, body);
  }

  @Post('school-years/:id/rollover')
  @ApiOkResponse({ schema: openApiSchema(RolloverResultSchema) })
  rollover(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', yearId) id: string,
    @Body(new ZodValidationPipe(RolloverRequestSchema)) body: RolloverRequest,
  ) {
    return this.secretariat.rollover(ctx, id, body);
  }

  @Post('imports/preview')
  @ApiOkResponse({ schema: openApiSchema(ImportPreviewSchema) })
  preview(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ImportRequestSchema)) body: ImportRequest,
  ) {
    return this.secretariat.preview(ctx, body);
  }

  @Post('imports')
  @ApiOkResponse({ schema: openApiSchema(ImportResultSchema) })
  import(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ImportRequestSchema)) body: ImportRequest,
  ) {
    return this.secretariat.import(ctx, body);
  }

  @Get('exports/students')
  async exportStudents(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', yearId) schoolYearId: string,
    @Res() reply: FastifyReply,
  ) {
    const csv = await this.secretariat.exportStudents(ctx, schoolYearId);
    await reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', 'attachment; filename="studenti.csv"')
      .header('cache-control', 'private, no-store')
      .send(csv);
  }
}
