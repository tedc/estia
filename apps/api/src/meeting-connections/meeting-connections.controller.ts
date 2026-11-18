import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import {
  ApiErrorSchema,
  type CancelRequest,
  CancelRequestSchema,
  ConnectionReportDetailSchema,
  ConnectionReportListSchema,
  ConnectionReportPreviewSchema,
  CreatedResponseSchema,
  type ImportConnectionReport,
  ImportConnectionReportSchema,
  idOf,
  type PreviewConnectionReport,
  PreviewConnectionReportSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { MeetingConnectionsService } from './meeting-connections.service';

const meetingId = new ZodValidationPipe(idOf('bodyMeeting'));
const reportId = new ZodValidationPipe(idOf('meetingConnectionReport'));

@ApiTags('meeting-connections')
@Controller('body-meetings/:id/connection-reports')
@UseGuards(SchoolContextGuard)
@ApiBadRequestResponse({ schema: openApiSchema(ApiErrorSchema) })
@ApiUnauthorizedResponse({ schema: openApiSchema(ApiErrorSchema) })
@ApiForbiddenResponse({ schema: openApiSchema(ApiErrorSchema) })
@ApiNotFoundResponse({ schema: openApiSchema(ApiErrorSchema) })
export class MeetingConnectionsController {
  constructor(private readonly connections: MeetingConnectionsService) {}

  @Get()
  @ApiOperation({
    summary: 'Resoconti della seduta',
    description:
      'Storico completo, annullati inclusi, dal più recente (id decrescente a parità di data). Solo presidente, segretario e amministrazione vedono i metadati; gli altri lettori ricevono canManage=false e reports=[].',
  })
  @ApiOkResponse({ schema: openApiSchema(ConnectionReportListSchema) })
  list(@CurrentSchool() ctx: SchoolContext, @Param('id', meetingId) id: string) {
    return this.connections.list(ctx, id);
  }

  @Get(':reportId')
  @ApiOperation({
    summary: 'Evidenza importata e confronto con l’appello corrente',
    description:
      'rows conserva gli abbinamenti dell’importazione; comparison mostra present e source dell’appello attuale. Gli account non vengono riabbinati e le durate duplicate non vengono sommate. Solo chi gestisce le presenze.',
  })
  @ApiOkResponse({ schema: openApiSchema(ConnectionReportDetailSchema) })
  detail(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Param('reportId', reportId) report: string,
  ) {
    return this.connections.detail(ctx, id, report);
  }

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({
    description:
      'Solo chi gestisce le presenze. CSV fino a 100000 caratteri; il parser ammette al massimo 2000 righe e 100 colonne. Non registra presenze e non modifica il verbale.',
  })
  @ApiBody({ schema: openApiSchema(PreviewConnectionReportSchema) })
  @ApiOkResponse({ schema: openApiSchema(ConnectionReportPreviewSchema) })
  @ApiUnprocessableEntityResponse({
    schema: openApiSchema(ApiErrorSchema),
    description: 'Seduta annullata (meeting_cancelled).',
  })
  preview(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Body(new ZodValidationPipe(PreviewConnectionReportSchema)) body: PreviewConnectionReport,
  ) {
    return this.connections.preview(ctx, id, body);
  }

  @Post()
  @ApiOperation({
    description:
      'Ricalcola l’anteprima e salva evidenze immutabili, anche dopo l’approvazione del verbale. Nessuna modifica all’appello. confirmedMeeting=true conferma che il file riguarda questa seduta, non soltanto lo stesso link.',
  })
  @ApiBody({ schema: openApiSchema(ImportConnectionReportSchema) })
  @ApiCreatedResponse({ schema: openApiSchema(CreatedResponseSchema) })
  @ApiConflictResponse({
    schema: openApiSchema(ApiErrorSchema),
    description:
      'Resoconto attivo già importato con gli stessi CSV, provider e mapping (connection_report_exists); rinominare il file non cambia la sua identità.',
  })
  @ApiUnprocessableEntityResponse({
    schema: openApiSchema(ApiErrorSchema),
    description: 'connection_report_invalid oppure meeting_cancelled.',
  })
  import(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Body(new ZodValidationPipe(ImportConnectionReportSchema)) body: ImportConnectionReport,
  ) {
    return this.connections.import(ctx, id, body);
  }

  @Post(':reportId/cancel')
  @ApiBody({ schema: openApiSchema(CancelRequestSchema) })
  @ApiCreatedResponse({ schema: openApiSchema(CreatedResponseSchema) })
  @ApiConflictResponse({
    schema: openApiSchema(ApiErrorSchema),
    description: 'Resoconto già annullato (connection_report_cancelled).',
  })
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', meetingId) id: string,
    @Param('reportId', reportId) report: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.connections.cancel(ctx, id, report, body);
  }
}
