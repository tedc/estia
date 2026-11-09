import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  ClassDaySheetSchema,
  type CreateLessonPaperSignature,
  CreateLessonPaperSignatureSchema,
  DateSchema,
  idOf,
  type OpenClassDaySheet,
  OpenClassDaySheetSchema,
} from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PaperRegisterService } from './paper-register.service';

const classIdPipe = new ZodValidationPipe(idOf('classGroup'));

/** The class register on paper (HYB-11): the day's sheet and the hours signed on it. */
@ApiTags('register')
@Controller()
@UseGuards(SchoolContextGuard)
export class PaperRegisterController {
  constructor(private readonly paper: PaperRegisterService) {}

  /** The class's sheet of a day (today without `date`): hours, signatures, students. */
  @Get('classes/:id/day-sheet')
  @ApiOkResponse({ schema: openApiSchema(ClassDaySheetSchema) })
  daySheet(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
  ) {
    return this.paper.daySheet(ctx, id, date ?? todayInItaly());
  }

  /** The sheet to attach the signed scan to, made once (the same id again). */
  @Post('classes/:id/day-sheet')
  openSheet(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Body(new ZodValidationPipe(OpenClassDaySheetSchema)) body: OpenClassDaySheet,
  ) {
    return this.paper.openSheet(ctx, id, body.date);
  }

  /** «Firmata sul foglio»: the office records an hour signed on the sheet. */
  @Post('classes/:id/paper-signatures')
  markPaperSigned(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Body(new ZodValidationPipe(CreateLessonPaperSignatureSchema)) body: CreateLessonPaperSignature,
  ) {
    return this.paper.markPaperSigned(ctx, id, body);
  }

  @Post('lesson-paper-signatures/:id/cancel')
  cancelPaperSigned(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('lessonPaperSignature'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.paper.cancelPaperSigned(ctx, id, body);
  }
}
