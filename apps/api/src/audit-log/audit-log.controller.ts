import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AccessLogPageSchema,
  type AccessLogQuery,
  AccessLogQuerySchema,
  AuditLogPageSchema,
  type AuditLogQuery,
  AuditLogQuerySchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { AuditLogService } from './audit-log.service';

@ApiTags('audit-log')
@Controller()
@UseGuards(SchoolContextGuard)
export class AuditLogController {
  constructor(private readonly auditLog: AuditLogService) {}

  /**
   * The register of actions of the school, newest first, a page at a time: by student (as the
   * target or in the details), action prefix, author and days. For `audit.read` (the
   * presidenza); the consultation itself is recorded as `audit_log.read`.
   */
  @Get('audit-log')
  @ApiOkResponse({ schema: openApiSchema(AuditLogPageSchema) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(AuditLogQuerySchema)) query: AuditLogQuery,
  ) {
    return this.auditLog.auditLog(ctx, query);
  }

  /**
   * The sign-in events of the school's people (accesses, failures, identities linked, passwords
   * set, sign-outs), newest first. For `audit.read`; recorded as `access_log.read`.
   */
  @Get('access-log')
  @ApiOkResponse({ schema: openApiSchema(AccessLogPageSchema) })
  access(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(AccessLogQuerySchema)) query: AccessLogQuery,
  ) {
    return this.auditLog.accessLog(ctx, query);
  }
}
