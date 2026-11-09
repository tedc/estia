import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelNotePaperAcknowledgement,
  CancelNotePaperAcknowledgementSchema,
  type CancelRequest,
  CancelRequestSchema,
  DisciplineAcknowledgementsSchema,
  idOf,
  type NoteAcknowledgementRequest,
  NoteAcknowledgementRequestSchema,
  type RecordMeasureDelivery,
  RecordMeasureDeliverySchema,
  type RecordPaperAppeal,
  RecordPaperAppealSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DisciplinePaperService } from './discipline-paper.service';

/** Measures and notes between paper and register (HYB-8): notices, receipts, paper appeals. */
@ApiTags('discipline')
@Controller()
@UseGuards(SchoolContextGuard)
export class DisciplinePaperController {
  constructor(private readonly paper: DisciplinePaperService) {}

  /** Where the notices of the student's measures and notes stand, with the school's choice. */
  @Get('students/:id/discipline-acknowledgements')
  @ApiOkResponse({ schema: openApiSchema(DisciplineAcknowledgementsSchema) })
  forStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.paper.forStudent(ctx, id);
  }

  /** The family takes notice of the measure in the register (date and time). */
  @Post('disciplinary-measures/:id/acknowledgement')
  acknowledgeMeasure(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryMeasure'))) id: string,
  ) {
    return this.paper.acknowledgeMeasure(ctx, id);
  }

  /** «Consegnato e firmato»: the receipt of the letter signed by a guardian. */
  @Post('disciplinary-measures/:id/delivery')
  recordDelivery(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryMeasure'))) id: string,
    @Body(new ZodValidationPipe(RecordMeasureDeliverySchema)) body: RecordMeasureDelivery,
  ) {
    return this.paper.recordDelivery(ctx, id, body);
  }

  @Post('disciplinary-measures/:id/delivery/cancel')
  cancelDelivery(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryMeasure'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.paper.cancelDelivery(ctx, id, body);
  }

  /** An appeal that came on paper or by PEC, with the day it was presented. */
  @Post('disciplinary-measures/:id/paper-appeals')
  recordPaperAppeal(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('disciplinaryMeasure'))) id: string,
    @Body(new ZodValidationPipe(RecordPaperAppealSchema)) body: RecordPaperAppeal,
  ) {
    return this.paper.recordPaperAppeal(ctx, id, body);
  }

  /** The «visto» of a note in the register, for one of its students. */
  @Post('notes/:id/acknowledgement')
  acknowledgeNote(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('note'))) id: string,
    @Body(new ZodValidationPipe(NoteAcknowledgementRequestSchema)) body: NoteAcknowledgementRequest,
  ) {
    return this.paper.acknowledgeNote(ctx, id, body.studentId);
  }

  /** «Visto firmato sul diario», marked by a teacher of the class. */
  @Post('notes/:id/paper-acknowledgement')
  markNoteOnPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('note'))) id: string,
    @Body(new ZodValidationPipe(NoteAcknowledgementRequestSchema)) body: NoteAcknowledgementRequest,
  ) {
    return this.paper.markNoteOnPaper(ctx, id, body.studentId);
  }

  @Post('notes/:id/paper-acknowledgement/cancel')
  cancelNoteOnPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('note'))) id: string,
    @Body(new ZodValidationPipe(CancelNotePaperAcknowledgementSchema))
    body: CancelNotePaperAcknowledgement,
  ) {
    return this.paper.cancelNoteOnPaper(ctx, id, body);
  }
}
