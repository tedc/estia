import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CreateDocumentTemplate,
  CreateDocumentTemplateSchema,
  CreatedResponseSchema,
  type DocumentTemplateListQuery,
  DocumentTemplateListQuerySchema,
  DocumentTemplateSchema,
  DocumentTemplateSummarySchema,
  idOf,
  type NewTemplateVersion,
  NewTemplateVersionSchema,
  type RetireDocumentTemplate,
  RetireDocumentTemplateSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DocumentTemplatesService } from './document-templates.service';

const templateId = new ZodValidationPipe(idOf('documentTemplate'));

/** The school's document templates (DOC-1): defined by the administration, read by the staff. */
@ApiTags('document-templates')
@Controller('document-templates')
@UseGuards(SchoolContextGuard)
export class DocumentTemplatesController {
  constructor(private readonly templates: DocumentTemplatesService) {}

  /** A new template with its first version; omitted choices take the initial values. */
  @Post()
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateDocumentTemplateSchema)) body: CreateDocumentTemplate,
  ) {
    return this.templates.create(ctx, body);
  }

  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(DocumentTemplateSummarySchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(DocumentTemplateListQuerySchema)) query: DocumentTemplateListQuery,
  ) {
    return this.templates.list(ctx, query);
  }

  @Get(':id')
  @ApiOkResponse({ schema: openApiSchema(DocumentTemplateSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', templateId) id: string) {
    return this.templates.get(ctx, id);
  }

  /** The next version: the old ones stay, with the documents born from them. */
  @Post(':id/versions')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  newVersion(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', templateId) id: string,
    @Body(new ZodValidationPipe(NewTemplateVersionSchema)) body: NewTemplateVersion,
  ) {
    return this.templates.newVersion(ctx, id, body);
  }

  /** Retired with a reason, never deleted. */
  @Post(':id/retire')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  retire(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', templateId) id: string,
    @Body(new ZodValidationPipe(RetireDocumentTemplateSchema)) body: RetireDocumentTemplate,
  ) {
    return this.templates.retire(ctx, id, body);
  }
}
