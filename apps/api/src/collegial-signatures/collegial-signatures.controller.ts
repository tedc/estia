import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AttendanceSheetSchema,
  type CancelRequest,
  CancelRequestSchema,
  CollegialSignaturesSchema,
  idOf,
  type RecordPaperSignature,
  RecordPaperSignatureSchema,
  type SignCollegialAct,
  SignCollegialActSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CollegialSignaturesService } from './collegial-signatures.service';

const meetingId = new ZodValidationPipe(idOf('bodyMeeting'));
const scrutinyId = new ZodValidationPipe(idOf('scrutiny'));
const versionPipe = new ZodValidationPipe(z.coerce.number().int().min(1).max(999));
const signBody = new ZodValidationPipe(SignCollegialActSchema);
const paperBody = new ZodValidationPipe(RecordPaperSignatureSchema);
const cancelBody = new ZodValidationPipe(CancelRequestSchema);

/**
 * Collegial bodies and scrutini between paper and register (HYB-7): attendance with a tap or from
 * the signed sheet, signatures of the minutes and of the tabellone in the register or on paper.
 */
@ApiTags('bodies')
@Controller()
@UseGuards(SchoolContextGuard)
export class CollegialSignaturesController {
  constructor(private readonly signatures: CollegialSignaturesService) {}

  /** The attendance sheet of a meeting: the convened, how each attendance was taken. */
  @Get('body-meetings/:id/attendance-sheet')
  @ApiOkResponse({ schema: openApiSchema(AttendanceSheetSchema) })
  attendanceSheet(@CurrentSchool() ctx: SchoolContext, @Param('id', meetingId) id: string) {
    return this.signatures.attendanceSheet(ctx, id);
  }

  /** A convened member marks «presente» with a tap, on the day of the meeting. */
  @Post('body-meetings/:id/attendance/self')
  markSelfPresent(@CurrentSchool() ctx: SchoolContext, @Param('id', meetingId) id: string) {
    return this.signatures.markSelfPresent(ctx, id);
  }

  @Get('body-meetings/:id/minutes/:version/signatures')
  @ApiOkResponse({ schema: openApiSchema(CollegialSignaturesSchema) })
  meetingMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Param('version', versionPipe) version: number,
  ) {
    return this.signatures.meetingMinutesSignatures(ctx, id, version);
  }

  /** Chair or secretary signs the minutes in the register: the first signature closes them. */
  @Post('body-meetings/:id/minutes/:version/signatures')
  signMeetingMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Param('version', versionPipe) version: number,
    @Body(signBody) body: SignCollegialAct,
  ) {
    return this.signatures.signMeetingMinutes(ctx, id, version, body);
  }

  /** «Firmato su carta»: the office records the signed minutes, with the date of the sheet. */
  @Post('body-meetings/:id/minutes/:version/paper-signature')
  recordMeetingMinutesPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Param('version', versionPipe) version: number,
    @Body(paperBody) body: RecordPaperSignature,
  ) {
    return this.signatures.recordMeetingMinutesPaper(ctx, id, version, body);
  }

  @Post('body-meetings/:id/minutes/:version/paper-signature/cancel')
  cancelMeetingMinutesPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Param('version', versionPipe) version: number,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.signatures.cancelMeetingMinutesPaper(ctx, id, version, body);
  }

  @Get('scrutinies/:id/minutes/:version/signatures')
  @ApiOkResponse({ schema: openApiSchema(CollegialSignaturesSchema) })
  scrutinyMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('version', versionPipe) version: number,
  ) {
    return this.signatures.scrutinyMinutesSignatures(ctx, id, version);
  }

  @Post('scrutinies/:id/minutes/:version/signatures')
  signScrutinyMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('version', versionPipe) version: number,
    @Body(signBody) body: SignCollegialAct,
  ) {
    return this.signatures.signScrutinyMinutes(ctx, id, version, body);
  }

  @Post('scrutinies/:id/minutes/:version/paper-signature')
  recordScrutinyMinutesPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('version', versionPipe) version: number,
    @Body(paperBody) body: RecordPaperSignature,
  ) {
    return this.signatures.recordScrutinyMinutesPaper(ctx, id, version, body);
  }

  @Post('scrutinies/:id/minutes/:version/paper-signature/cancel')
  cancelScrutinyMinutesPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('version', versionPipe) version: number,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.signatures.cancelScrutinyMinutesPaper(ctx, id, version, body);
  }

  /** The signatures of the tabellone: chair, secretary and (if the school asks) every teacher. */
  @Get('scrutinies/:id/board/signatures')
  @ApiOkResponse({ schema: openApiSchema(CollegialSignaturesSchema) })
  board(@CurrentSchool() ctx: SchoolContext, @Param('id', scrutinyId) id: string) {
    return this.signatures.boardSignatures(ctx, id);
  }

  @Post('scrutinies/:id/board/signatures')
  signBoard(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Body(signBody) body: SignCollegialAct,
  ) {
    return this.signatures.signBoard(ctx, id, body);
  }

  @Post('scrutinies/:id/board/paper-signature')
  recordBoardPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Body(paperBody) body: RecordPaperSignature,
  ) {
    return this.signatures.recordBoardPaper(ctx, id, body);
  }

  @Post('scrutinies/:id/board/paper-signature/cancel')
  cancelBoardPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.signatures.cancelBoardPaper(ctx, id, body);
  }
}
