import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddDocumentVersion,
  AddDocumentVersionSchema,
  type CreateDocument,
  CreateDocumentSchema,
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

  /** Work plan, programme taught (drafted from the signed lessons), final report, 15 May. */
  @Post('documents')
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateDocumentSchema)) body: CreateDocument,
  ) {
    return this.documents.create(ctx, body);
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
}
