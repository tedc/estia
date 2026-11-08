import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddTitolarioClass,
  AddTitolarioClassSchema,
  type CancelProtocolEntry,
  CancelProtocolEntrySchema,
  type CancelRequest,
  CancelRequestSchema,
  CreatedResponseSchema,
  type DailyRegisterQuery,
  DailyRegisterQuerySchema,
  DailyRegisterSchema,
  type FileProtocolEntry,
  FileProtocolEntrySchema,
  idOf,
  LoadedTitolarioSchema,
  type OpenProtocolFile,
  OpenProtocolFileSchema,
  ProtocolEntrySchema,
  ProtocolFileSchema,
  type ProtocolListQuery,
  ProtocolListQuerySchema,
  RegisteredProtocolEntrySchema,
  type RegisterProtocolEntry,
  RegisterProtocolEntrySchema,
  TitolarioClassSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ProtocolFilesService } from './files.service';
import { ProtocolService } from './protocol.service';

const entryId = new ZodValidationPipe(idOf('protocolEntry'));
const classId = new ZodValidationPipe(idOf('protocolClass'));

@ApiTags('protocol')
@Controller()
@UseGuards(SchoolContextGuard)
export class ProtocolController {
  constructor(
    private readonly protocol: ProtocolService,
    private readonly files: ProtocolFilesService,
  ) {}

  /** The titolario of the school, retired classes included. */
  @Get('protocol/classes')
  @ApiOkResponse({ schema: openApiSchema(z.array(TitolarioClassSchema)) })
  classes(@CurrentSchool() ctx: SchoolContext) {
    return this.protocol.classes(ctx);
  }

  @Post('protocol/classes')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  addClass(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AddTitolarioClassSchema)) body: AddTitolarioClass,
  ) {
    return this.protocol.addClass(ctx, body);
  }

  /** Loads the default titolario: only the codes the school does not have yet. */
  @Post('protocol/classes/defaults')
  @ApiOkResponse({ schema: openApiSchema(LoadedTitolarioSchema) })
  loadDefaults(@CurrentSchool() ctx: SchoolContext) {
    return this.protocol.loadDefaults(ctx);
  }

  @Post('protocol/classes/:id/retire')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  retireClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.protocol.retireClass(ctx, id, body);
  }

  /** Registers a document: the next number of the year, with the fingerprint of the document. */
  @Post('protocol/entries')
  @ApiOkResponse({ schema: openApiSchema(RegisteredProtocolEntrySchema) })
  register(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RegisterProtocolEntrySchema)) body: RegisterProtocolEntry,
  ) {
    return this.protocol.register(ctx, body);
  }

  @Get('protocol/entries')
  @ApiOkResponse({ schema: openApiSchema(z.array(ProtocolEntrySchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(ProtocolListQuerySchema)) query: ProtocolListQuery,
  ) {
    return this.protocol.list(ctx, query);
  }

  @Get('protocol/entries/:id')
  @ApiOkResponse({ schema: openApiSchema(ProtocolEntrySchema) })
  entry(@CurrentSchool() ctx: SchoolContext, @Param('id', entryId) id: string) {
    return this.protocol.entry(ctx, id);
  }

  /** The Segnatura.xml of an entry, as a file, with the school's IPA, AOO and register codes. */
  @Get('protocol/entries/:id/segnatura.xml')
  async segnaturaXml(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', entryId) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { number, year, xml } = await this.protocol.segnaturaXml(ctx, id);
    await reply
      .header('cache-control', 'private, no-store')
      .header('content-type', 'application/xml; charset=utf-8')
      .header('content-disposition', `attachment; filename="segnatura-${year}-${number}.xml"`)
      .send(xml);
  }

  /** Annulled with reason and authorisation, by who answers for the protocol service. */
  @Post('protocol/entries/:id/cancel')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', entryId) id: string,
    @Body(new ZodValidationPipe(CancelProtocolEntrySchema)) body: CancelProtocolEntry,
  ) {
    return this.protocol.cancel(ctx, id, body);
  }

  /**
   * The daily register of a date, as JSON or (`format=csv`) as the CSV file, whose SHA-256 is
   * in the `x-register-sha256` header and in the JSON.
   */
  @Get('protocol/daily-register')
  @ApiOkResponse({ schema: openApiSchema(DailyRegisterSchema) })
  async dailyRegister(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(DailyRegisterQuerySchema)) query: DailyRegisterQuery,
    @Res() reply: FastifyReply,
  ) {
    const { csv, ...register } = await this.protocol.dailyRegister(ctx, query.date);
    reply.header('cache-control', 'private, no-store').header('x-register-sha256', register.sha256);
    if (query.format === 'csv')
      await reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header(
          'content-disposition',
          `attachment; filename="registro-protocollo-${query.date}.csv"`,
        )
        .send(csv);
    else await reply.send(register);
  }

  /** A fascicolo on a class of the titolario («VII.4/2026/3»). */
  @Post('protocol/files')
  openFile(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(OpenProtocolFileSchema)) body: OpenProtocolFile,
  ) {
    return this.files.open(ctx, body);
  }

  @Get('protocol/files/:id')
  @ApiOkResponse({ schema: openApiSchema(ProtocolFileSchema) })
  file(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('protocolFile'))) id: string,
  ) {
    return this.files.get(ctx, id);
  }

  @Post('protocol/files/:id/entries')
  addToFile(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('protocolFile'))) id: string,
    @Body(new ZodValidationPipe(FileProtocolEntrySchema)) body: FileProtocolEntry,
  ) {
    return this.files.addEntry(ctx, id, body);
  }

  @Post('protocol/files/:id/close')
  closeFile(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('protocolFile'))) id: string,
  ) {
    return this.files.close(ctx, id);
  }
}
