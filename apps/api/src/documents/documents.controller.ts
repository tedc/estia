import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddDocumentVersion,
  AddDocumentVersionSchema,
  type CancelDocument,
  CancelDocumentSchema,
  type CreateDocument,
  CreateDocumentSchema,
  type DocumentListQuery,
  DocumentListQuerySchema,
  DocumentSchema,
  DocumentSummarySchema,
  idOf,
  type ReturnDocument,
  ReturnDocumentSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DocumentsService } from './documents.service';

const documentId = new ZodValidationPipe(idOf('schoolDocument'));

@ApiTags('documents')
@Controller()
@UseGuards(SchoolContextGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  /**
   * Work plan, programme taught (drafted from the signed lessons), final report, 15 May; or
   * `custom`, from a template of the school on the object of its scope, prefilled (DOC-3).
   */
  @Post('documents')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateDocumentSchema)) body: CreateDocument,
  ) {
    return this.documents.create(ctx, body);
  }

  /** The documents filled from templates the person may read, newest first. */
  @Get('documents')
  @ApiOkResponse({ schema: openApiSchema(z.array(DocumentSummarySchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(DocumentListQuerySchema)) query: DocumentListQuery,
  ) {
    return this.documents.list(ctx, query);
  }

  @Get('documents/:id')
  @ApiOkResponse({ schema: openApiSchema(DocumentSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', documentId) id: string) {
    return this.documents.get(ctx, id);
  }

  @Get('classes/:id/documents')
  @ApiOkResponse({ schema: openApiSchema(z.array(DocumentSummarySchema)) })
  forClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.documents.forClass(ctx, id);
  }

  @Post('documents/:id/versions')
  addVersion(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', documentId) id: string,
    @Body(new ZodValidationPipe(AddDocumentVersionSchema)) body: AddDocumentVersion,
  ) {
    return this.documents.addVersion(ctx, id, body);
  }

  @Post('documents/:id/submit')
  submit(@CurrentSchool() ctx: SchoolContext, @Param('id', documentId) id: string) {
    return this.documents.submit(ctx, id);
  }

  @Post('documents/:id/approve')
  approve(@CurrentSchool() ctx: SchoolContext, @Param('id', documentId) id: string) {
    return this.documents.approve(ctx, id);
  }

  /** Back to draft, with what to change. */
  @Post('documents/:id/return')
  giveBack(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', documentId) id: string,
    @Body(new ZodValidationPipe(ReturnDocumentSchema)) body: ReturnDocument,
  ) {
    return this.documents.giveBack(ctx, id, body);
  }

  /** Cancelled with a reason while not approved: it stays, marked cancelled (DOC-3). */
  @Post('documents/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', documentId) id: string,
    @Body(new ZodValidationPipe(CancelDocumentSchema)) body: CancelDocument,
  ) {
    return this.documents.cancel(ctx, id, body);
  }
}
