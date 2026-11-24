import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AlboSettings,
  AlboSettingsSchema,
  type AssessmentPaperSettings,
  AssessmentPaperSettingsSchema,
  type AssessmentSettings,
  AssessmentSettingsSchema,
  type BookingSettings,
  BookingSettingsSchema,
  type ClassExitClearanceSettings,
  ClassExitClearanceSettingsSchema,
  type ClientAccessSettings,
  ClientAccessSettingsSchema,
  type CollegialSignatureSettings,
  CollegialSignatureSettingsSchema,
  type CommunicationSettings,
  CommunicationSettingsSchema,
  type CompensationReportSettings,
  CompensationReportSettingsSchema,
  type ConsentChannelSettings,
  ConsentChannelSettingsSchema,
  type ConvocationSettings,
  ConvocationSettingsSchema,
  type CoverOptionsSettings,
  CoverOptionsSettingsSchema,
  type CoverSettings,
  CoverSettingsSchema,
  type CoverSheetSettings,
  CoverSheetSettingsSchema,
  type DelegationSettings,
  DelegationSettingsSchema,
  type DeliberationSettings,
  DeliberationSettingsSchema,
  type DisciplinePaperSettings,
  DisciplinePaperSettingsSchema,
  type EmergencyProtocolSettings,
  EmergencyProtocolSettingsSchema,
  type ExtraHoursSettings,
  ExtraHoursSettingsSchema,
  type FamilyActSettings,
  FamilyActSettingsSchema,
  type GradeScaleSettings,
  GradeScaleSettingsSchema,
  type GradeSettings,
  GradeSettingsSchema,
  type HiringSettings,
  HiringSettingsSchema,
  type HoursSettings,
  HoursSettingsSchema,
  type MadSettings,
  MadSettingsSchema,
  type MadSettingsView,
  MadSettingsViewSchema,
  type MeetingReminderSettings,
  MeetingReminderSettingsSchema,
  type MeetingReportCardSettings,
  MeetingReportCardSettingsSchema,
  type MeetingSettings,
  MeetingSettingsSchema,
  type OrganisationSettings,
  OrganisationSettingsSchema,
  type PaperRegisterSettings,
  PaperRegisterSettingsSchema,
  type PaymentSettings,
  PaymentSettingsSchema,
  type PersonalMinutesSettings,
  PersonalMinutesSettingsSchema,
  type PlanSignatureChannelSettings,
  PlanSignatureChannelSettingsSchema,
  type PlanSignatureSettings,
  PlanSignatureSettingsSchema,
  type PlanSignNoticeSettings,
  PlanSignNoticeSettingsSchema,
  type PreservationSettings,
  PreservationSettingsSchema,
  type ProtocolSegnaturaSettings,
  ProtocolSegnaturaSettingsSchema,
  type PublicOrganigramSettings,
  PublicOrganigramSettingsSchema,
  type PushSettings,
  PushSettingsSchema,
  type RecoveryOptOutSettings,
  RecoveryOptOutSettingsSchema,
  type RefundSettings,
  RefundSettingsSchema,
  type RegisterSettings,
  RegisterSettingsSchema,
  type ReligionJudgementSettings,
  ReligionJudgementSettingsSchema,
  type ReligionJudgementSettingsView,
  ReligionJudgementSettingsViewSchema,
  type RiskSettings,
  RiskSettingsSchema,
  type ScrutinyMinutesSettings,
  ScrutinyMinutesSettingsSchema,
  type ScrutinyMinutesSettingsView,
  ScrutinyMinutesSettingsViewSchema,
  type ScrutinySettings,
  ScrutinySettingsSchema,
  type SecondFactorSettings,
  SecondFactorSettingsSchema,
  type SessionSettings,
  SessionSettingsSchema,
  type SignInSettings,
  SignInSettingsSchema,
  type StaffAbsenceSettings,
  StaffAbsenceSettingsSchema,
  type StaffAttendanceSettings,
  StaffAttendanceSettingsSchema,
  type StaffCertificateSettings,
  StaffCertificateSettingsSchema,
  type StaffCertificateSettingsView,
  StaffCertificateSettingsViewSchema,
  type StaffDeciderSettings,
  StaffDeciderSettingsSchema,
  type StaffLeaveSettings,
  StaffLeaveSettingsSchema,
  type StudentAthleteSettings,
  StudentAthleteSettingsSchema,
  type StudentAthleteSettingsView,
  StudentAthleteSettingsViewSchema,
  type SubjectAbsenceSettings,
  SubjectAbsenceSettingsSchema,
  type SubstitutionSignatureSettings,
  SubstitutionSignatureSettingsSchema,
  type TabelloneSettings,
  TabelloneSettingsSchema,
  type TextbookCapsSettings,
  TextbookCapsSettingsSchema,
  type TextbookListSettings,
  TextbookListSettingsSchema,
  type TextbookLoanSettings,
  TextbookLoanSettingsSchema,
  type TextbookPublicationSettings,
  TextbookPublicationSettingsSchema,
  type TripSettings,
  TripSettingsSchema,
} from '@registro/contracts';

import {
  DEFAULT_MAD_DECLARATION,
  DEFAULT_MAD_LIMITS,
  DEFAULT_MAD_PRIVACY_NOTICE,
  DEFAULT_RELIGION_JUDGEMENT_SCALE,
  DEFAULT_SPORT_LEVELS,
} from '@registro/domain';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import {
  ALBO,
  ASSESSMENT_PAPERS,
  ASSESSMENTS,
  BOOKINGS,
  CLASS_EXIT_CLEARANCE,
  CLIENT_ACCESS,
  COLLEGIAL_SIGNATURES,
  COMMUNICATIONS,
  COMPENSATION_REPORTS,
  CONSENT_CHANNELS,
  CONVOCATION,
  COVER,
  COVER_OPTIONS,
  COVER_SHEET,
  DEFAULT_SCRUTINY_MINUTES,
  DEFAULT_STAFF_CERTIFICATES,
  DELEGATIONS,
  DELIBERATIONS,
  DISCIPLINE_PAPER,
  EMERGENCY_PROTOCOL,
  EXTRA_HOURS,
  FAMILY_ACTS,
  GRADE_SCALE,
  HIRING,
  HOURS,
  MAD,
  MEETING_REMINDER,
  MEETING_REPORT_CARDS,
  MEETINGS,
  ORGANISATION,
  PAPER_REGISTER,
  PAYMENTS,
  PERSONAL_MINUTES,
  PLAN_SIGN_NOTICE,
  PLAN_SIGNATURE_CHANNELS,
  PLAN_SIGNATURES,
  PRESERVATION,
  PROTOCOL_SEGNATURA,
  PUBLIC_ORGANIGRAM,
  PUSH,
  RECOVERY_OPT_OUT,
  REFUNDS,
  REGISTER,
  RELIGION_JUDGEMENTS,
  RISK,
  SCRUTINY,
  SCRUTINY_MINUTES,
  SECOND_FACTOR,
  SESSION,
  STAFF_ABSENCES,
  STAFF_ATTENDANCE,
  STAFF_CERTIFICATES,
  STAFF_DECIDERS,
  STAFF_LEAVE,
  STUDENT_ATHLETES,
  SUBJECT_ABSENCES,
  SUBSTITUTION_SIGNATURES,
  TABELLONE,
  TEXTBOOK_CAPS,
  TEXTBOOK_LIST,
  TEXTBOOK_LOAN,
  TEXTBOOK_PUBLICATION,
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

  /** The roles that need a second factor after the password here (SEC-4). */
  @Get('second-factor-settings')
  @ApiOkResponse({ schema: openApiSchema(SecondFactorSettingsSchema) })
  secondFactor(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, SECOND_FACTOR);
  }

  @Post('second-factor-settings')
  updateSecondFactor(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SecondFactorSettingsSchema)) body: SecondFactorSettings,
  ) {
    return this.settings.updateCriteria(ctx, SECOND_FACTOR, {
      requiredFor: body.requiredFor,
    });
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

  /** Notice of the regulations by kind of body; a kind left out uses the school's notice. */
  @Get('convocation-settings')
  @ApiOkResponse({ schema: openApiSchema(ConvocationSettingsSchema) })
  convocation(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, CONVOCATION);
  }

  @Post('convocation-settings')
  updateConvocation(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ConvocationSettingsSchema)) body: ConvocationSettings,
  ) {
    return this.settings.updateCriteria(ctx, CONVOCATION, body);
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

  /** How the absences of the personnel count by kind of contract, and the decree (PERS-12). */
  @Get('staff-absence-settings')
  @ApiOkResponse({ schema: openApiSchema(StaffAbsenceSettingsSchema) })
  staffAbsences(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, STAFF_ABSENCES);
  }

  @Post('staff-absence-settings')
  updateStaffAbsences(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(StaffAbsenceSettingsSchema)) body: StaffAbsenceSettings,
  ) {
    return this.settings.updateCriteria(ctx, STAFF_ABSENCES, body);
  }

  /** Presenze del personale (PERS-13): paper sheet, reader or both; tolerance and overtime. */
  @Get('staff-attendance-settings')
  @ApiOkResponse({ schema: openApiSchema(StaffAttendanceSettingsSchema) })
  staffAttendance(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, STAFF_ATTENDANCE);
  }

  @Post('staff-attendance-settings')
  updateStaffAttendance(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(StaffAttendanceSettingsSchema)) body: StaffAttendanceSettings,
  ) {
    return this.settings.updateCriteria(ctx, STAFF_ATTENDANCE, body);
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

  /** The book list of students and families: recommended books, activation codes (TXT-2). */
  @Get('textbook-list-settings')
  @ApiOkResponse({ schema: openApiSchema(TextbookListSettingsSchema) })
  textbookList(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, TEXTBOOK_LIST);
  }

  @Post('textbook-list-settings')
  updateTextbookList(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TextbookListSettingsSchema)) body: TextbookListSettings,
  ) {
    return this.settings.updateCriteria(ctx, TEXTBOOK_LIST, body);
  }

  /** How the school lends its books: ranking criteria, ISEE threshold, return day (TXT-3). */
  @Get('textbook-loan-settings')
  @ApiOkResponse({ schema: openApiSchema(TextbookLoanSettingsSchema) })
  textbookLoan(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, TEXTBOOK_LOAN);
  }

  @Post('textbook-loan-settings')
  updateTextbookLoan(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TextbookLoanSettingsSchema)) body: TextbookLoanSettings,
  ) {
    return this.settings.updateCriteria(ctx, TEXTBOOK_LOAN, body);
  }

  /** The adopted books on the public page and the separator of their CSV (TXT-4). */
  @Get('textbook-publication-settings')
  @ApiOkResponse({ schema: openApiSchema(TextbookPublicationSettingsSchema) })
  textbookPublication(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, TEXTBOOK_PUBLICATION);
  }

  @Post('textbook-publication-settings')
  updateTextbookPublication(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TextbookPublicationSettingsSchema))
    body: TextbookPublicationSettings,
  ) {
    return this.settings.updateCriteria(ctx, TEXTBOOK_PUBLICATION, body);
  }

  /** The rules of bookings of rooms and resources: lengths, weeks, timetable and approvers. */
  @Get('booking-settings')
  @ApiOkResponse({ schema: openApiSchema(BookingSettingsSchema) })
  bookings(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, BOOKINGS);
  }

  @Post('booking-settings')
  updateBookings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(BookingSettingsSchema)) body: BookingSettings,
  ) {
    return this.settings.updateCriteria(ctx, BOOKINGS, body);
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

  /** How the minutes of a proposed report (rendiconto) become whole hours: DSGA and principal. */
  @Get('compensation-report-settings')
  @ApiOkResponse({ schema: openApiSchema(CompensationReportSettingsSchema) })
  compensationReports(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, COMPENSATION_REPORTS);
  }

  @Post('compensation-report-settings')
  updateCompensationReports(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CompensationReportSettingsSchema)) body: CompensationReportSettings,
  ) {
    return this.settings.updateCriteria(ctx, COMPENSATION_REPORTS, body);
  }

  /** Who decides the requests of the personnel desk: DSGA or principal, principal or vicario. */
  @Get('staff-decider-settings')
  @ApiOkResponse({ schema: openApiSchema(StaffDeciderSettingsSchema) })
  staffDeciders(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, STAFF_DECIDERS);
  }

  @Post('staff-decider-settings')
  updateStaffDeciders(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(StaffDeciderSettingsSchema)) body: StaffDeciderSettings,
  ) {
    return this.settings.updateCriteria(ctx, STAFF_DECIDERS, body);
  }

  /** The principal's dated delegations: who may receive one, whether the protocol is required. */
  @Get('delegation-settings')
  @ApiOkResponse({ schema: openApiSchema(DelegationSettingsSchema) })
  delegations(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, DELEGATIONS);
  }

  @Post('delegation-settings')
  updateDelegations(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(DelegationSettingsSchema)) body: DelegationSettings,
  ) {
    return this.settings.updateCriteria(ctx, DELEGATIONS, body);
  }

  /** A student's own monte ore: the reasons the school admits, whether the act is required. */
  @Get('personal-minutes-settings')
  @ApiOkResponse({ schema: openApiSchema(PersonalMinutesSettingsSchema) })
  personalMinutes(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PERSONAL_MINUTES);
  }

  @Post('personal-minutes-settings')
  updatePersonalMinutes(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PersonalMinutesSettingsSchema)) body: PersonalMinutesSettings,
  ) {
    return this.settings.updateCriteria(ctx, PERSONAL_MINUTES, body);
  }

  /** How the absences in the lessons of a subject count, and whether the pagella shows them. */
  @Get('subject-absence-settings')
  @ApiOkResponse({ schema: openApiSchema(SubjectAbsenceSettingsSchema) })
  subjectAbsences(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, SUBJECT_ABSENCES);
  }

  @Post('subject-absence-settings')
  updateSubjectAbsences(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SubjectAbsenceSettingsSchema)) body: SubjectAbsenceSettings,
  ) {
    return this.settings.updateCriteria(ctx, SUBJECT_ABSENCES, body);
  }

  /** Who may publish communications to the school, a plesso, a class, named people. */
  @Get('communication-settings')
  @ApiOkResponse({ schema: openApiSchema(CommunicationSettingsSchema) })
  communications(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, COMMUNICATIONS);
  }

  @Post('communication-settings')
  updateCommunications(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CommunicationSettingsSchema)) body: CommunicationSettings,
  ) {
    return this.settings.updateCriteria(ctx, COMMUNICATIONS, body);
  }

  /** Days an act stays on the albo by kind, when the publisher does not say otherwise. */
  @Get('albo-settings')
  @ApiOkResponse({ schema: openApiSchema(AlboSettingsSchema) })
  albo(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, ALBO);
  }

  @Post('albo-settings')
  updateAlbo(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AlboSettingsSchema)) body: AlboSettings,
  ) {
    return this.settings.updateCriteria(ctx, ALBO, body);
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

  /** The scale of the judgements of religion and the alternative activity, with the suggestion. */
  @Get('religion-judgement-settings')
  @ApiOkResponse({ schema: openApiSchema(ReligionJudgementSettingsViewSchema) })
  async religionJudgements(
    @CurrentSchool() ctx: SchoolContext,
  ): Promise<ReligionJudgementSettingsView> {
    const settings = await this.settings.criteria(ctx, RELIGION_JUDGEMENTS);
    return { ...settings, defaults: { scale: [...DEFAULT_RELIGION_JUDGEMENT_SCALE] } };
  }

  @Post('religion-judgement-settings')
  updateReligionJudgements(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ReligionJudgementSettingsSchema)) body: ReligionJudgementSettings,
  ) {
    return this.settings.updateCriteria(ctx, RELIGION_JUDGEMENTS, body);
  }

  /** The kinds of assessment that count in the daily and weekly limits of the agenda. */
  @Get('assessment-settings')
  @ApiOkResponse({ schema: openApiSchema(AssessmentSettingsSchema) })
  assessments(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, ASSESSMENTS);
  }

  @Post('assessment-settings')
  updateAssessments(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AssessmentSettingsSchema)) body: AssessmentSettings,
  ) {
    return this.settings.updateCriteria(ctx, ASSESSMENTS, body);
  }

  /** The paper of an assessment: from when its teacher may show it to the class (PRV-1). */
  @Get('assessment-paper-settings')
  @ApiOkResponse({ schema: openApiSchema(AssessmentPaperSettingsSchema) })
  assessmentPapers(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, ASSESSMENT_PAPERS);
  }

  @Post('assessment-paper-settings')
  updateAssessmentPapers(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AssessmentPaperSettingsSchema)) body: AssessmentPaperSettings,
  ) {
    return this.settings.updateCriteria(ctx, ASSESSMENT_PAPERS, body);
  }

  /** External tools (PRV-2): minutes an access lasts, whether the points of proposals are kept. */
  @Get('client-access-settings')
  @ApiOkResponse({ schema: openApiSchema(ClientAccessSettingsSchema) })
  clientAccess(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, CLIENT_ACCESS);
  }

  @Post('client-access-settings')
  updateClientAccess(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ClientAccessSettingsSchema)) body: ClientAccessSettings,
  ) {
    return this.settings.updateCriteria(ctx, CLIENT_ACCESS, body);
  }

  /** Sessions and sign-in (SEC-3, SEC-5): inactivity, recent sign-in, wrong passwords. */
  @Get('session-settings')
  @ApiOkResponse({ schema: openApiSchema(SessionSettingsSchema) })
  session(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, SESSION);
  }

  @Post('session-settings')
  updateSession(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SessionSettingsSchema)) body: SessionSettings,
  ) {
    return this.settings.updateCriteria(ctx, SESSION, body);
  }

  /** What else the cover dashboard offers: anticipations, late entries, early exits (SUB-6). */
  @Get('cover-options-settings')
  @ApiOkResponse({ schema: openApiSchema(CoverOptionsSettingsSchema) })
  coverOptions(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, COVER_OPTIONS);
  }

  @Post('cover-options-settings')
  updateCoverOptions(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CoverOptionsSettingsSchema)) body: CoverOptionsSettings,
  ) {
    return this.settings.updateCriteria(ctx, COVER_OPTIONS, body);
  }

  /** Who leaves when the class leaves early: the families' visto for minors (SUB-10). */
  @Get('class-exit-clearance-settings')
  @ApiOkResponse({ schema: openApiSchema(ClassExitClearanceSettingsSchema) })
  classExitClearance(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, CLASS_EXIT_CLEARANCE);
  }

  @Post('class-exit-clearance-settings')
  updateClassExitClearance(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ClassExitClearanceSettingsSchema)) body: ClassExitClearanceSettings,
  ) {
    return this.settings.updateCriteria(ctx, CLASS_EXIT_CLEARANCE, body);
  }

  /**
   * The day's cover sheet of the ATA personnel (SUB-9): which profiles, plesso or whole school,
   * «classe vigilata da me», links per plesso without an account.
   */
  @Get('cover-sheet-settings')
  @ApiOkResponse({ schema: openApiSchema(CoverSheetSettingsSchema) })
  coverSheet(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, COVER_SHEET);
  }

  @Post('cover-sheet-settings')
  updateCoverSheet(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CoverSheetSettingsSchema)) body: CoverSheetSettings,
  ) {
    return this.settings.updateCriteria(ctx, COVER_SHEET, body);
  }

  /** The register of the class: the days in which who signed a lesson may correct its topic. */
  @Get('register-settings')
  @ApiOkResponse({ schema: openApiSchema(RegisterSettingsSchema) })
  register(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, REGISTER);
  }

  @Post('register-settings')
  updateRegister(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RegisterSettingsSchema)) body: RegisterSettings,
  ) {
    return this.settings.updateCriteria(ctx, REGISTER, body);
  }

  /** What of the organigram Amministrazione trasparente shows, and where (ORG-2). */
  @Get('public-organigram-settings')
  @ApiOkResponse({ schema: openApiSchema(PublicOrganigramSettingsSchema) })
  publicOrganigram(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PUBLIC_ORGANIGRAM);
  }

  @Post('public-organigram-settings')
  updatePublicOrganigram(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PublicOrganigramSettingsSchema)) body: PublicOrganigramSettings,
  ) {
    return this.settings.updateCriteria(ctx, PUBLIC_ORGANIGRAM, body);
  }

  /** Colloqui generali: blocks with the same teacher a family may book for each child (MEE-2). */
  @Get('meeting-settings')
  @ApiOkResponse({ schema: openApiSchema(MeetingSettingsSchema) })
  meetings(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, MEETINGS);
  }

  @Post('meeting-settings')
  updateMeetings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(MeetingSettingsSchema)) body: MeetingSettings,
  ) {
    return this.settings.updateCriteria(ctx, MEETINGS, body);
  }

  /** When the families are reminded of a booked meeting: days before and time (MEE-3). */
  @Get('meeting-reminder-settings')
  @ApiOkResponse({ schema: openApiSchema(MeetingReminderSettingsSchema) })
  meetingReminder(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, MEETING_REMINDER);
  }

  @Post('meeting-reminder-settings')
  updateMeetingReminder(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(MeetingReminderSettingsSchema)) body: MeetingReminderSettings,
  ) {
    return this.settings.updateCriteria(ctx, MEETING_REMINDER, body);
  }

  /** What a push notification says on the lock screen: the kind of news or none (NOT-3). */
  @Get('push-settings')
  @ApiOkResponse({ schema: openApiSchema(PushSettingsSchema) })
  push(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PUSH);
  }

  @Post('push-settings')
  updatePush(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PushSettingsSchema)) body: PushSettings,
  ) {
    return this.settings.updateCriteria(ctx, PUSH, body);
  }

  /** The tabellone published to the families: a suspended judgement, days visible (SCR-3). */
  @Get('tabellone-settings')
  @ApiOkResponse({ schema: openApiSchema(TabelloneSettingsSchema) })
  tabellone(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, TABELLONE);
  }

  @Post('tabellone-settings')
  updateTabellone(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(TabelloneSettingsSchema)) body: TabelloneSettings,
  ) {
    return this.settings.updateCriteria(ctx, TABELLONE, body);
  }

  /** PEI, PDP, PFI and PFP: the family signs in the register, on paper, or both (HYB-6). */
  @Get('plan-signature-channel-settings')
  @ApiOkResponse({ schema: openApiSchema(PlanSignatureChannelSettingsSchema) })
  planSignatureChannels(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PLAN_SIGNATURE_CHANNELS);
  }

  @Post('plan-signature-channel-settings')
  updatePlanSignatureChannels(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PlanSignatureChannelSettingsSchema))
    body: PlanSignatureChannelSettings,
  ) {
    return this.settings.updateCriteria(ctx, PLAN_SIGNATURE_CHANNELS, body);
  }

  /** Supplenze: notice and signature in the register, on the paper sheet, or both (SUB-7). */
  @Get('substitution-signature-settings')
  @ApiOkResponse({ schema: openApiSchema(SubstitutionSignatureSettingsSchema) })
  substitutionSignatures(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, SUBSTITUTION_SIGNATURES);
  }

  @Post('substitution-signature-settings')
  updateSubstitutionSignatures(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SubstitutionSignatureSettingsSchema))
    body: SubstitutionSignatureSettings,
  ) {
    return this.settings.updateCriteria(ctx, SUBSTITUTION_SIGNATURES, body);
  }

  /** The class register on paper: where hours are signed, who saves the roll call (HYB-11). */
  @Get('paper-register-settings')
  @ApiOkResponse({ schema: openApiSchema(PaperRegisterSettingsSchema) })
  paperRegister(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PAPER_REGISTER);
  }

  @Post('paper-register-settings')
  updatePaperRegister(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PaperRegisterSettingsSchema)) body: PaperRegisterSettings,
  ) {
    return this.settings.updateCriteria(ctx, PAPER_REGISTER, body);
  }

  /** Not using the recovery course: who declares when of age, and the deadline (REC-2). */
  @Get('recovery-opt-out-settings')
  @ApiOkResponse({ schema: openApiSchema(RecoveryOptOutSettingsSchema) })
  recoveryOptOut(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, RECOVERY_OPT_OUT);
  }

  @Post('recovery-opt-out-settings')
  updateRecoveryOptOut(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RecoveryOptOutSettingsSchema)) body: RecoveryOptOutSettings,
  ) {
    return this.settings.updateCriteria(ctx, RECOVERY_OPT_OUT, body);
  }

  /** Convocations of substitutes (PERS-9): how many at once, hours to answer, who is skipped. */
  @Get('hiring-settings')
  @ApiOkResponse({ schema: openApiSchema(HiringSettingsSchema) })
  hiring(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, HIRING);
  }

  @Post('hiring-settings')
  updateHiring(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(HiringSettingsSchema)) body: HiringSettings,
  ) {
    return this.settings.updateCriteria(ctx, HIRING, body);
  }

  /** Certificates of the personnel (PERS-11): form, signer, models, with the register's suggestion. */
  @Get('staff-certificate-settings')
  @ApiOkResponse({ schema: openApiSchema(StaffCertificateSettingsViewSchema) })
  async staffCertificates(
    @CurrentSchool() ctx: SchoolContext,
  ): Promise<StaffCertificateSettingsView> {
    const settings = await this.settings.criteria(ctx, STAFF_CERTIFICATES);
    return { ...settings, defaults: DEFAULT_STAFF_CERTIFICATES };
  }

  @Post('staff-certificate-settings')
  updateStaffCertificates(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(StaffCertificateSettingsSchema)) body: StaffCertificateSettings,
  ) {
    return this.settings.updateCriteria(ctx, STAFF_CERTIFICATES, body);
  }

  /** Extra hours of the teachers: which support courses count, a substitution as hour or minutes. */
  @Get('extra-hours-settings')
  @ApiOkResponse({ schema: openApiSchema(ExtraHoursSettingsSchema) })
  extraHours(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, EXTRA_HOURS);
  }

  @Post('extra-hours-settings')
  updateExtraHours(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ExtraHoursSettingsSchema)) body: ExtraHoursSettings,
  ) {
    return this.settings.updateCriteria(ctx, EXTRA_HOURS, body);
  }

  /** How the daily register of protocol goes to preservation (PROT-1). */
  @Get('preservation-settings')
  @ApiOkResponse({ schema: openApiSchema(PreservationSettingsSchema) })
  preservation(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PRESERVATION);
  }

  @Post('preservation-settings')
  updatePreservation(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PreservationSettingsSchema)) body: PreservationSettings,
  ) {
    return this.settings.updateCriteria(ctx, PRESERVATION, body);
  }

  /** The emergency protocol register: prefix, numbering, who authorises it (PROT-5). */
  @Get('emergency-protocol-settings')
  @ApiOkResponse({ schema: openApiSchema(EmergencyProtocolSettingsSchema) })
  emergencyProtocol(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, EMERGENCY_PROTOCOL);
  }

  @Post('emergency-protocol-settings')
  updateEmergencyProtocol(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(EmergencyProtocolSettingsSchema)) body: EmergencyProtocolSettings,
  ) {
    return this.settings.updateCriteria(ctx, EMERGENCY_PROTOCOL, body);
  }

  /** The codes of the segnatura di protocollo: IPA, AOO and register (PROT-7). */
  @Get('protocol-segnatura-settings')
  @ApiOkResponse({ schema: openApiSchema(ProtocolSegnaturaSettingsSchema) })
  protocolSegnatura(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PROTOCOL_SEGNATURA);
  }

  @Post('protocol-segnatura-settings')
  updateProtocolSegnatura(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ProtocolSegnaturaSettingsSchema)) body: ProtocolSegnaturaSettings,
  ) {
    return this.settings.updateCriteria(ctx, PROTOCOL_SEGNATURA, body);
  }

  /** Which approved plans (PEI, PDP, PFI) are notified to who signs them (PLAN-4). */
  @Get('plan-sign-notice-settings')
  @ApiOkResponse({ schema: openApiSchema(PlanSignNoticeSettingsSchema) })
  planSignNotice(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PLAN_SIGN_NOTICE);
  }

  @Post('plan-sign-notice-settings')
  updatePlanSignNotice(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PlanSignNoticeSettingsSchema)) body: PlanSignNoticeSettings,
  ) {
    return this.settings.updateCriteria(ctx, PLAN_SIGN_NOTICE, body);
  }

  /** Who signs the plans of a student of age: the student alone, or with the guardians (PLAN-5). */
  @Get('plan-signature-settings')
  @ApiOkResponse({ schema: openApiSchema(PlanSignatureSettingsSchema) })
  planSignatures(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PLAN_SIGNATURES);
  }

  @Post('plan-signature-settings')
  updatePlanSignatures(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PlanSignatureSettingsSchema)) body: PlanSignatureSettings,
  ) {
    return this.settings.updateCriteria(ctx, PLAN_SIGNATURES, body);
  }

  /** Student-athletes (PLAN-8): sporting levels, sporting motive, derogation proposed for. */
  @Get('student-athlete-settings')
  @ApiOkResponse({ schema: openApiSchema(StudentAthleteSettingsViewSchema) })
  async studentAthletes(@CurrentSchool() ctx: SchoolContext): Promise<StudentAthleteSettingsView> {
    const settings = await this.settings.criteria(ctx, STUDENT_ATHLETES);
    return { ...settings, defaults: { sportLevels: [...DEFAULT_SPORT_LEVELS] } };
  }

  @Post('student-athlete-settings')
  updateStudentAthletes(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(StudentAthleteSettingsSchema)) body: StudentAthleteSettings,
  ) {
    return this.settings.updateCriteria(ctx, STUDENT_ATHLETES, body);
  }

  /** The school as creditor on its pagoPA notices: name, codice fiscale, CBILL, contacts. */
  @Get('payment-settings')
  @ApiOkResponse({ schema: openApiSchema(PaymentSettingsSchema) })
  payments(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, PAYMENTS);
  }

  /** Changed by the DSGA or the dirigente. */
  @Post('payment-settings')
  updatePayments(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PaymentSettingsSchema)) body: PaymentSettings,
  ) {
    return this.settings.updateCriteria(ctx, PAYMENTS, body);
  }

  /** Refunds of paid notices: partial amounts, the reference of the transfer (PAG-6). */
  @Get('refund-settings')
  @ApiOkResponse({ schema: openApiSchema(RefundSettingsSchema) })
  refunds(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, REFUNDS);
  }

  @Post('refund-settings')
  updateRefunds(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RefundSettingsSchema)) body: RefundSettings,
  ) {
    return this.settings.updateCriteria(ctx, REFUNDS, body);
  }

  /**
   * Messe a disposizione (PERS-10): the public form open or closed, the months they are kept,
   * what is asked, the order of the office, the privacy notice and the declaration (with the
   * register's suggested texts), the titolario class and who the protocol entries are for.
   */
  @Get('mad-settings')
  @ApiOkResponse({ schema: openApiSchema(MadSettingsViewSchema) })
  async mad(@CurrentSchool() ctx: SchoolContext): Promise<MadSettingsView> {
    const settings = await this.settings.criteria(ctx, MAD);
    return {
      ...settings,
      limits: settings.limits ?? { ...DEFAULT_MAD_LIMITS },
      defaults: {
        privacyNotice: DEFAULT_MAD_PRIVACY_NOTICE,
        declaration: DEFAULT_MAD_DECLARATION,
        limits: { ...DEFAULT_MAD_LIMITS },
      },
    };
  }

  @Post('mad-settings')
  updateMad(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(MadSettingsSchema)) body: MadSettings,
  ) {
    return this.settings.updateCriteria(ctx, MAD, body);
  }

  /** Forms: answered in the register, on the paper slip recorded by the office, or both (HYB-2). */
  @Get('consent-channel-settings')
  @ApiOkResponse({ schema: openApiSchema(ConsentChannelSettingsSchema) })
  consentChannels(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, CONSENT_CHANNELS);
  }

  @Post('consent-channel-settings')
  updateConsentChannels(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ConsentChannelSettingsSchema)) body: ConsentChannelSettings,
  ) {
    return this.settings.updateCriteria(ctx, CONSENT_CHANNELS, body);
  }

  /** Delegations, permissions and early exits of the family: register, paper or both (HYB-5). */
  @Get('family-act-settings')
  @ApiOkResponse({ schema: openApiSchema(FamilyActSettingsSchema) })
  familyActs(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, FAMILY_ACTS);
  }

  @Post('family-act-settings')
  updateFamilyActs(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(FamilyActSettingsSchema)) body: FamilyActSettings,
  ) {
    return this.settings.updateCriteria(ctx, FAMILY_ACTS, body);
  }

  /** Meetings and report cards between paper and register (HYB-10). */
  @Get('meeting-report-card-settings')
  @ApiOkResponse({ schema: openApiSchema(MeetingReportCardSettingsSchema) })
  meetingReportCards(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, MEETING_REPORT_CARDS);
  }

  @Post('meeting-report-card-settings')
  updateMeetingReportCards(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(MeetingReportCardSettingsSchema)) body: MeetingReportCardSettings,
  ) {
    return this.settings.updateCriteria(ctx, MEETING_REPORT_CARDS, body);
  }

  /** Organi collegiali e scrutini: presenze, verbale e tabellone su carta, nel registro o entrambi (HYB-7). */
  @Get('collegial-signature-settings')
  @ApiOkResponse({ schema: openApiSchema(CollegialSignatureSettingsSchema) })
  collegialSignatures(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, COLLEGIAL_SIGNATURES);
  }

  @Post('collegial-signature-settings')
  updateCollegialSignatures(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CollegialSignatureSettingsSchema))
    body: CollegialSignatureSettings,
  ) {
    return this.settings.updateCriteria(ctx, COLLEGIAL_SIGNATURES, body);
  }

  /** Discipline and notes: notice, appeal and «visto» in the register, on paper, or both (HYB-8). */
  @Get('discipline-paper-settings')
  @ApiOkResponse({ schema: openApiSchema(DisciplinePaperSettingsSchema) })
  disciplinePaper(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.criteria(ctx, DISCIPLINE_PAPER);
  }

  @Post('discipline-paper-settings')
  updateDisciplinePaper(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(DisciplinePaperSettingsSchema)) body: DisciplinePaperSettings,
  ) {
    return this.settings.updateCriteria(ctx, DISCIPLINE_PAPER, body);
  }
}
