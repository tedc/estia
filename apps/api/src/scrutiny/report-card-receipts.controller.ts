import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CreatedResponseSchema,
  idOf,
  type RecordReportCardPaperReceipt,
  RecordReportCardPaperReceiptSchema,
  ReportCardReceiptsSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ReportCardReceiptsService } from './report-card-receipts.service';

const scrutinyId = new ZodValidationPipe(idOf('scrutiny'));
const studentId = new ZodValidationPipe(idOf('student'));

/** The receipt of the pagella, in the register or on paper (HYB-10). */
@ApiTags('scrutiny')
@Controller()
@UseGuards(SchoolContextGuard)
export class ReportCardReceiptsController {
  constructor(private readonly receipts: ReportCardReceiptsService) {}

  /** Who has seen the pagella of the class, in the register or on paper, and who is missing. */
  @Get('scrutinies/:id/report-card-receipts')
  @ApiOkResponse({ schema: openApiSchema(ReportCardReceiptsSchema) })
  classReceipts(@CurrentSchool() ctx: SchoolContext, @Param('id', scrutinyId) id: string) {
    return this.receipts.classReceipts(ctx, id);
  }

  /** The family confirms in the register that it has seen the pagella. */
  @Post('scrutinies/:id/report-cards/:studentId/acknowledgement')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  acknowledge(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('studentId', studentId) student: string,
  ) {
    return this.receipts.acknowledge(ctx, id, student);
  }

  /** The office records the pagella handed over and signed by a guardian on paper. */
  @Post('scrutinies/:id/report-cards/:studentId/paper-receipt')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  recordPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('studentId', studentId) student: string,
    @Body(new ZodValidationPipe(RecordReportCardPaperReceiptSchema))
    body: RecordReportCardPaperReceipt,
  ) {
    return this.receipts.recordPaper(ctx, id, student, body);
  }

  @Post('scrutinies/:id/report-cards/:studentId/paper-receipt/cancel')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  cancelPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', scrutinyId) id: string,
    @Param('studentId', studentId) student: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.receipts.cancelPaper(ctx, id, student, body);
  }
}
