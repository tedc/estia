import { Body, Controller, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  IssuedStaffCertificateSchema,
  type IssueStaffCertificate,
  IssueStaffCertificateSchema,
  idOf,
  PendingCertificateRequestSchema,
  StaffCertificateSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StaffCertificatesService } from './staff-certificates.service';

const userId = new ZodValidationPipe(idOf('user'));
const certificateId = new ZodValidationPipe(idOf('staffCertificate'));

@ApiTags('staff-records')
@Controller()
@UseGuards(SchoolContextGuard)
export class StaffCertificatesController {
  constructor(private readonly certificates: StaffCertificatesService) {}

  /** The certificates and declarations of a person: the office, or the person. */
  @Get('staff-records/:userId/certificates')
  @ApiOkResponse({ schema: openApiSchema(z.array(StaffCertificateSchema)) })
  list(@CurrentSchool() ctx: SchoolContext, @Param('userId', userId) id: string) {
    return this.certificates.list(ctx, id);
  }

  /** The office issues a certificate of service or a declaration, protocolled and sent. */
  @Post('staff-records/:userId/certificates')
  @ApiOkResponse({ schema: openApiSchema(IssuedStaffCertificateSchema) })
  issue(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', userId) id: string,
    @Body(new ZodValidationPipe(IssueStaffCertificateSchema)) body: IssueStaffCertificate,
  ) {
    return this.certificates.issue(ctx, id, body);
  }

  /** The requests of certificates at the desk waiting for the office. */
  @Get('staff-certificates/requests')
  @ApiOkResponse({ schema: openApiSchema(z.array(PendingCertificateRequestSchema)) })
  pendingRequests(@CurrentSchool() ctx: SchoolContext) {
    return this.certificates.pendingRequests(ctx);
  }

  /** The PDF: the digital original, or the paper one to print. */
  @Get('staff-certificates/:id/pdf')
  @ApiProduces('application/pdf')
  async pdf(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', certificateId) id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { body, filename } = await this.certificates.pdf(ctx, id);
    void reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'private, no-store');
    return body;
  }

  @Post('staff-certificates/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', certificateId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.certificates.cancel(ctx, id, body);
  }
}
