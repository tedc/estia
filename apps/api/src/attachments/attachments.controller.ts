import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AttachmentListQuery,
  AttachmentListQuerySchema,
  AttachmentSchema,
  type CancelRequest,
  CancelRequestSchema,
  idOf,
  type UploadAttachmentQuery,
  UploadAttachmentQuerySchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { AttachmentsService } from './attachments.service';

const attachmentId = new ZodValidationPipe(idOf('attachment'));

@ApiTags('attachments')
@Controller()
@UseGuards(SchoolContextGuard)
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  /** The bytes as `application/octet-stream`; the type is read from the content. */
  @Post('attachments')
  @ApiConsumes('application/octet-stream')
  @ApiBody({ required: true, schema: { type: 'string', format: 'binary' } })
  @ApiOkResponse({ schema: openApiSchema(AttachmentSchema) })
  upload(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(UploadAttachmentQuerySchema)) query: UploadAttachmentQuery,
    @Body() body: unknown,
  ) {
    return this.attachments.upload(ctx, query, body);
  }

  @Get('attachments')
  @ApiOkResponse({ schema: openApiSchema(z.array(AttachmentSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(AttachmentListQuerySchema)) query: AttachmentListQuery,
  ) {
    return this.attachments.list(ctx, query);
  }

  @Get('attachments/:id/content')
  async download(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', attachmentId) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { row, body } = await this.attachments.download(ctx, id);
    await reply
      .header('content-type', row.contentType)
      .header('content-length', String(body.length))
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'private, no-store')
      .header(
        'content-disposition',
        `attachment; filename="file"; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
      )
      .send(body);
  }

  @Post('attachments/:id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', attachmentId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.attachments.withdraw(ctx, id, body);
  }
}
