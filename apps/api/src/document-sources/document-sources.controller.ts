import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  DocumentPrefillSchema,
  type DocumentSourceListQuery,
  DocumentSourceListQuerySchema,
  DocumentSourceSchema,
  type PrefillDocument,
  PrefillDocumentSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DocumentSourcesService } from './document-sources.service';

/** The sources of the data that prefill a document (DOC-2), and the draft of a template. */
@ApiTags('document-sources')
@Controller('document-sources')
@UseGuards(SchoolContextGuard)
export class DocumentSourcesController {
  constructor(private readonly sources: DocumentSourcesService) {}

  /** The catalog; with `scope`, only what a template of that scope may name. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(DocumentSourceSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(DocumentSourceListQuerySchema)) query: DocumentSourceListQuery,
  ) {
    return this.sources.catalog(ctx, query);
  }

  /** The draft of a template on an object, from the register's data: nothing is saved. */
  @Post('prefill')
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchema(DocumentPrefillSchema) })
  prefill(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PrefillDocumentSchema)) body: PrefillDocument,
  ) {
    return this.sources.prefill(ctx, body);
  }
}
