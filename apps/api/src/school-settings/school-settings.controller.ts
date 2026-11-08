import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CoverSettings,
  CoverSettingsSchema,
  type DeliberationSettings,
  DeliberationSettingsSchema,
  type GradeScaleSettings,
  GradeScaleSettingsSchema,
  type GradeSettings,
  GradeSettingsSchema,
  type HoursSettings,
  HoursSettingsSchema,
  type OrganisationSettings,
  OrganisationSettingsSchema,
  type RiskSettings,
  RiskSettingsSchema,
  type ScrutinyMinutesSettings,
  ScrutinyMinutesSettingsSchema,
  type ScrutinyMinutesSettingsView,
  ScrutinyMinutesSettingsViewSchema,
  type ScrutinySettings,
  ScrutinySettingsSchema,
  type SignInSettings,
  SignInSettingsSchema,
  type StaffLeaveSettings,
  StaffLeaveSettingsSchema,
  type TextbookCapsSettings,
  TextbookCapsSettingsSchema,
  type TripSettings,
  TripSettingsSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import {
  COVER,
  DEFAULT_SCRUTINY_MINUTES,
  DELIBERATIONS,
  GRADE_SCALE,
  HOURS,
  ORGANISATION,
  RISK,
  SCRUTINY,
  SCRUTINY_MINUTES,
  STAFF_LEAVE,
  TEXTBOOK_CAPS,
  TRIPS,
} from './criteria';
import { SchoolSettingsService } from './school-settings.service';

@ApiTags('school-settings')
@Controller('school')
@UseGuards(SchoolContextGuard)
export class SchoolSettingsController {
  constructor(private readonly settings: SchoolSettingsService) {}

  /** The grade criteria of the school: the pass mark of averages during the year. */
  @Get('grade-settings')
  @ApiOkResponse({ schema: openApiSchema(GradeSettingsSchema) })
  grades(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.grades(ctx);
  }

  /** Changed by the presidenza, after the collegio docenti decides. */
  @Post('grade-settings')
  updateGrades(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(GradeSettingsSchema)) body: GradeSettings,
  ) {
    return this.settings.updateGrades(ctx, body);
  }

  /** The roles that sign in only with SPID or CIE here (no school password). */
  @Get('sign-in-settings')
  @ApiOkResponse({ schema: openApiSchema(SignInSettingsSchema) })
  signIn(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.signIn(ctx);
  }

  @Post('sign-in-settings')
  updateSignIn(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SignInSettingsSchema)) body: SignInSettings,
  ) {
    return this.settings.updateSignIn(ctx, body);
  }

  /** Scrutinio: rounding of the proposals, most debts for a suspended judgement. */
  @Get('scrutiny-settings')
  @ApiOkResponse({ schema: openApiSchema(ScrutinySettingsSchema) })
  scrutiny(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, SCRUTINY);
  }

  @Post('scrutiny-settings')
  updateScrutiny(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ScrutinySettingsSchema)) body: ScrutinySettings,
  ) {
    return this.settings.updateCriteria(ctx, SCRUTINY, body);
  }

  /** Regulations: notice for convening bodies, students per accompanying teacher. */
  @Get('organisation-settings')
  @ApiOkResponse({ schema: openApiSchema(OrganisationSettingsSchema) })
  organisation(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, ORGANISATION);
  }

  @Post('organisation-settings')
  updateOrganisation(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(OrganisationSettingsSchema)) body: OrganisationSettings,
  ) {
    return this.settings.updateCriteria(ctx, ORGANISATION, body);
  }

  /** Thresholds of the dropout-risk signals. */
  @Get('risk-settings')
  @ApiOkResponse({ schema: openApiSchema(RiskSettingsSchema) })
  risk(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, RISK);
  }

  @Post('risk-settings')
  updateRisk(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RiskSettingsSchema)) body: RiskSettings,
  ) {
    return this.settings.updateCriteria(ctx, RISK, body);
  }

  /** Yearly hours of Educazione civica and orientation per class. */
  @Get('hours-settings')
  @ApiOkResponse({ schema: openApiSchema(HoursSettingsSchema) })
  hours(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, HOURS);
  }

  @Post('hours-settings')
  updateHours(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(HoursSettingsSchema)) body: HoursSettings,
  ) {
    return this.settings.updateCriteria(ctx, HOURS, body);
  }

  /** What «+» and «-» are worth in the grades typed from now on. */
  @Get('grade-scale-settings')
  @ApiOkResponse({ schema: openApiSchema(GradeScaleSettingsSchema) })
  gradeScale(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, GRADE_SCALE);
  }

  @Post('grade-scale-settings')
  updateGradeScale(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(GradeScaleSettingsSchema)) body: GradeScaleSettings,
  ) {
    return this.settings.updateCriteria(ctx, GRADE_SCALE, body);
  }

  /** Regulations of the collegial bodies: who must all be present, what a tie does. */
  @Get('deliberation-settings')
  @ApiOkResponse({ schema: openApiSchema(DeliberationSettingsSchema) })
  deliberations(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, DELIBERATIONS);
  }

  @Post('deliberation-settings')
  updateDeliberations(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(DeliberationSettingsSchema)) body: DeliberationSettings,
  ) {
    return this.settings.updateCriteria(ctx, DELIBERATIONS, body);
  }

  /** Limits of the CCNL for holidays and permits. */
  @Get('staff-leave-settings')
  @ApiOkResponse({ schema: openApiSchema(StaffLeaveSettingsSchema) })
  staffLeave(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, STAFF_LEAVE);
  }

  @Post('staff-leave-settings')
  updateStaffLeave(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(StaffLeaveSettingsSchema)) body: StaffLeaveSettings,
  ) {
    return this.settings.updateCriteria(ctx, STAFF_LEAVE, body);
  }

  /** Spending caps of the required books by year of course (DM 43/2012 and following). */
  @Get('textbook-caps-settings')
  @ApiOkResponse({ schema: openApiSchema(TextbookCapsSettingsSchema) })
  textbookCaps(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, TEXTBOOK_CAPS);
  }

  @Post('textbook-caps-settings')
  updateTextbookCaps(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TextbookCapsSettingsSchema)) body: TextbookCapsSettings,
  ) {
    return this.settings.updateCriteria(ctx, TEXTBOOK_CAPS, body);
  }

  /** From what share of its students on a trip a class counts as away. */
  @Get('trip-settings')
  @ApiOkResponse({ schema: openApiSchema(TripSettingsSchema) })
  trips(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, TRIPS);
  }

  @Post('trip-settings')
  updateTrips(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TripSettingsSchema)) body: TripSettings,
  ) {
    return this.settings.updateCriteria(ctx, TRIPS, body);
  }

  /** How the cover dashboard ranks who can take an hour: the school's criteria, in order. */
  @Get('cover-settings')
  @ApiOkResponse({ schema: openApiSchema(CoverSettingsSchema) })
  cover(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, COVER);
  }

  @Post('cover-settings')
  updateCover(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CoverSettingsSchema)) body: CoverSettings,
  ) {
    return this.settings.updateCriteria(ctx, COVER, body);
  }

  /** The school's model of the minutes of a scrutinio, with the register's suggested one. */
  @Get('scrutiny-minutes-settings')
  @ApiOkResponse({ schema: openApiSchema(ScrutinyMinutesSettingsViewSchema) })
  async scrutinyMinutes(@CurrentSchool() ctx: SchoolContext): Promise<ScrutinyMinutesSettingsView> {
    const settings = await this.settings.criteria(ctx, SCRUTINY_MINUTES);
    return { ...settings, defaults: DEFAULT_SCRUTINY_MINUTES };
  }

  @Post('scrutiny-minutes-settings')
  updateScrutinyMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ScrutinyMinutesSettingsSchema)) body: ScrutinyMinutesSettings,
  ) {
    return this.settings.updateCriteria(ctx, SCRUTINY_MINUTES, body);
  }
}
