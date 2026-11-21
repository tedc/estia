import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AccessibilityLinksSchema,
  AccessibilityReportListSchema,
  type AccessibilitySettings,
  AccessibilitySettingsSchema,
  type AnswerAccessibilityReport,
  AnswerAccessibilityReportSchema,
  idOf,
  MinistryCodeSchema,
  type RecordAccessibilityReport,
  RecordAccessibilityReportSchema,
  type SubmitAccessibilityReport,
  SubmitAccessibilityReportSchema,
  SubmittedAccessibilityReportSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ACCESSIBILITY } from '../school-settings/criteria';
import { SchoolSettingsService } from '../school-settings/school-settings.service';
import { AccessibilityService } from './accessibility.service';

const ministryCode = new ZodValidationPipe(MinistryCodeSchema);

/**
 * The accessibility of a school without signing in (A11Y-16): the links of its public pages and
 * of the sign-in, and the form to report a barrier. Rate limited like every public route.
 */
@ApiTags('public')
@Controller('public/schools/:ministryCode/accessibility')
export class AccessibilityPublicController {
  constructor(private readonly accessibility: AccessibilityService) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(AccessibilityLinksSchema) })
  links(@Param('ministryCode', ministryCode) code: string) {
    return this.accessibility.publicLinks(code);
  }

  @Post('reports')
  @ApiOkResponse({ schema: openApiSchema(SubmittedAccessibilityReportSchema) })
  submit(
    @Param('ministryCode', ministryCode) code: string,
    @Body(new ZodValidationPipe(SubmitAccessibilityReportSchema)) body: SubmitAccessibilityReport,
  ) {
    return this.accessibility.submit(code, body);
  }
}

/** The same links in the register, the school's choice and the reports for the presidenza. */
@ApiTags('accessibility')
@Controller()
@UseGuards(SchoolContextGuard)
export class AccessibilityController {
  constructor(
    private readonly accessibility: AccessibilityService,
    private readonly settings: SchoolSettingsService,
  ) {}

  @Get('accessibility')
  @ApiOkResponse({ schema: openApiSchema(AccessibilityLinksSchema) })
  links(@CurrentSchool() ctx: SchoolContext) {
    return this.accessibility.links(ctx);
  }

  /** The statement on form.agid.gov.it and the contact for the reports (a group of criteria). */
  @Get('school/accessibility-settings')
  @ApiOkResponse({ schema: openApiSchema(AccessibilitySettingsSchema) })
  readSettings(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, ACCESSIBILITY);
  }

  @Post('school/accessibility-settings')
  updateSettings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AccessibilitySettingsSchema)) body: AccessibilitySettings,
  ) {
    return this.settings.updateCriteria(ctx, ACCESSIBILITY, body);
  }

  @Get('accessibility-reports')
  @ApiOkResponse({ schema: openApiSchema(AccessibilityReportListSchema) })
  reports(@CurrentSchool() ctx: SchoolContext) {
    return this.accessibility.reports(ctx);
  }

  /** A report that came by email, letter or phone, recorded by the presidenza. */
  @Post('accessibility-reports')
  record(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RecordAccessibilityReportSchema)) body: RecordAccessibilityReport,
  ) {
    return this.accessibility.record(ctx, body);
  }

  @Post('accessibility-reports/:id/answer')
  answer(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('accessibilityReport'))) id: string,
    @Body(new ZodValidationPipe(AnswerAccessibilityReportSchema)) body: AnswerAccessibilityReport,
  ) {
    return this.accessibility.answer(ctx, id, body);
  }
}
