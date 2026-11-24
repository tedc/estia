import type {
  AccessibilitySettings,
  AlboSettings,
  AssessmentPaperSettings,
  AssessmentSettings,
  BookingSettings,
  ClassExitClearanceSettings,
  ClientAccessSettings,
  CollegialSignatureSettings,
  CommunicationSettings,
  CompensationReportSettings,
  ConsentChannelSettings,
  ConvocationSettings,
  CoverOptionsSettings,
  CoverSettings,
  CoverSheetSettings,
  DelegationSettings,
  DeliberationSettings,
  DisciplinePaperSettings,
  EmergencyProtocolSettings,
  ExtraHoursSettings,
  FamilyActSettings,
  GradeScaleSettings,
  HiringSettings,
  HoursSettings,
  MadSettings,
  MeetingReminderSettings,
  MeetingReportCardSettings,
  MeetingSettings,
  OrganisationSettings,
  PaperRegisterSettings,
  PaymentSettings,
  PersonalMinutesSettings,
  PlanSignatureChannelSettings,
  PlanSignatureSettings,
  PlanSignNoticeSettings,
  PreservationSettings,
  ProtocolSegnaturaSettings,
  PublicOrganigramSettings,
  PushSettings,
  RecoveryOptOutSettings,
  RefundSettings,
  RegisterSettings,
  ReligionJudgementSettings,
  RiskSettings,
  ScrutinyMinutesSettings,
  ScrutinySettings,
  SecondFactorSettings,
  SessionSettings,
  StaffAbsenceSettings,
  StaffAttendanceSettings,
  StaffCertificateSettings,
  StaffDeciderSettings,
  StaffLeaveSettings,
  StudentAthleteSettings,
  SubjectAbsenceSettings,
  SubstitutionSignatureSettings,
  TabelloneSettings,
  TextbookCapsSettings,
  TextbookListSettings,
  TextbookLoanSettings,
  TextbookPublicationSettings,
  TripSettings,
} from '@registro/contracts';
import { memberships, protocolClasses, schools, type TenantTransaction } from '@registro/db';
import {
  type ActChannel,
  ANNUAL_MINUTES_REASONS,
  ASSESSMENT_KINDS,
  type AssessmentKind,
  type AssessmentPaperPolicy,
  ATA_ROLES,
  type AttendanceOptions,
  actChannelOf,
  adultPlanSignersOf,
  type BlankBallotsRule,
  BOOKING_APPROVERS,
  type BodyKind,
  type BookingApprovers,
  type BookingRules,
  type BookListOptions,
  CAMPUS_PUBLISH_RULES,
  type CircularPaperPolicy,
  CLASS_PUBLISH_RULES,
  type ClientAccessOptions,
  type CollegialSignaturePolicy,
  type CompanionCommitmentPolicy,
  type ConvocationNoticeRules,
  type CoverCriterion,
  type CoverOptions,
  type CoverSheetPolicy,
  type CreditorSettings,
  checkCbillCode,
  checkCoverCriteria,
  checkCoverSheetPolicy,
  checkCreditorTaxCode,
  checkJudgementScale,
  checkLoanCriteria,
  checkMadLimits,
  checkMadPolicy,
  checkMinutesTemplate,
  checkSegnaturaCodes,
  checkSportLevels,
  checkStaffAbsenceRules,
  checkStaffCertificatePolicy,
  checkStatementUrl,
  clockRecordingOf,
  collegialSignaturePolicyOf,
  coverSheetPolicyOf,
  DECLARATION_PLACEHOLDERS,
  DEFAULT_ASSESSMENT_PAPER_POLICY,
  DEFAULT_ATTENDANCE_OPTIONS,
  DEFAULT_BLANK_BALLOTS_RULE,
  DEFAULT_BOOK_LIST_OPTIONS,
  DEFAULT_BOOKING_RULES,
  DEFAULT_CIRCULAR_PAPER_POLICY,
  DEFAULT_CLIENT_ACCESS_OPTIONS,
  DEFAULT_COLLEGIAL_SIGNATURE_POLICY,
  DEFAULT_COMPANION_COMMITMENT_POLICY,
  DEFAULT_CONSENT_ANSWER_CHANNEL,
  DEFAULT_CONVOCATION_NOTICE_RULES,
  DEFAULT_COVER_CRITERIA,
  DEFAULT_COVER_OPTIONS,
  DEFAULT_COVER_SHEET_POLICY,
  DEFAULT_CREDITOR_SETTINGS,
  DEFAULT_DELEGATION_POLICY,
  DEFAULT_DISABILITY_COMPANION_RATIO,
  DEFAULT_DISCIPLINE_PAPER_POLICY,
  DEFAULT_DROPOUT_RISK_AUDIENCE,
  DEFAULT_EMERGENCY_RULES,
  DEFAULT_EXIT_CLEARANCE_POLICY,
  DEFAULT_EXTRA_HOURS_RULES,
  DEFAULT_FAMILY_ACT_POLICY,
  DEFAULT_FORMAT_REDUCTIONS,
  DEFAULT_HIRING_RULES,
  DEFAULT_HOURS_REQUIREMENTS,
  DEFAULT_JUSTIFICATION_CHANNEL,
  DEFAULT_MAD_DECLARATION,
  DEFAULT_MAD_LIMITS,
  DEFAULT_MAD_POLICY,
  DEFAULT_MAD_PRIVACY_NOTICE,
  DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER,
  DEFAULT_MEETING_REMINDER,
  DEFAULT_MEETING_REPORT_CARD_POLICY,
  DEFAULT_MINUTES_LABELS,
  DEFAULT_MINUTES_TEMPLATE,
  DEFAULT_PAPER_REGISTER_POLICY,
  DEFAULT_PERSONAL_MINUTES_POLICY,
  DEFAULT_PLAN_SIGN_NOTICE_POLICY,
  DEFAULT_PLAN_SIGNATURE_CHANNELS,
  DEFAULT_PLAN_SIGNATURE_POLICY,
  DEFAULT_PRESERVATION_POLICY,
  DEFAULT_PUBLIC_ORGANIGRAM,
  DEFAULT_PUBLIC_REGISTER_KINDS,
  DEFAULT_PUBLICATION_DAYS,
  DEFAULT_PUBLISH_POLICY,
  DEFAULT_PUBLISHED_OUTCOME_RULES,
  DEFAULT_PUSH_DETAIL,
  DEFAULT_QUORUM_RULES,
  DEFAULT_RECOVERY_OPT_OUT_POLICY,
  DEFAULT_REFUND_POLICY,
  DEFAULT_RELIGION_JUDGEMENT_SCALE,
  DEFAULT_REPORT_HOUR_ROUNDING,
  DEFAULT_RISK_THRESHOLDS,
  DEFAULT_SECOND_FACTOR_ROLES,
  DEFAULT_STAFF_ABSENCE_RULES,
  DEFAULT_STAFF_ATTENDANCE_POLICY,
  DEFAULT_STAFF_CERTIFICATE_POLICY,
  DEFAULT_STAFF_DECIDER_POLICY,
  DEFAULT_STAFF_LEAVE_RULES,
  DEFAULT_STAFF_REQUEST_CHANNEL_POLICY,
  DEFAULT_STUDENT_ATHLETE_OPTIONS,
  DEFAULT_SUBJECT_ABSENCE_OPTIONS,
  DEFAULT_SUBSTITUTION_SIGNATURE_POLICY,
  DEFAULT_TEXTBOOK_LOAN_POLICY,
  DEFAULT_TEXTBOOK_PUBLICATION,
  DEFAULT_TIE_RULE,
  DEFAULT_TITOLARIO,
  DEFAULT_TOPIC_CORRECTION_DAYS,
  DELEGATE_ROLES,
  type DelegationPolicy,
  type DisciplinePaperPolicy,
  type DropoutRiskAudience,
  EMERGENCY_NUMBERINGS,
  EMERGENCY_OPENER_ROLES,
  type EmergencyNumbering,
  type EmergencyRegisterRules,
  type ExitClearancePolicy,
  type ExtraHoursRules,
  earlyExitDecidersOf,
  exitWithoutVistoOf,
  type FamilyActPolicy,
  type HiringRules,
  type HoursRequirement,
  isContactEmail,
  isEmergencyPrefix,
  isReturnByDay,
  JUSTIFICATION_MOTIVES,
  type JustificationMotive,
  knownAnticipationSignature,
  knownClosureKinds,
  knownNoticeByKind,
  knownPlanKinds,
  MAD_ORDERS,
  type MadLimits,
  type MadOrder,
  type MadPolicy,
  type MeetingReminderRule,
  type MeetingReportCardPolicy,
  MINUTES_PLACEHOLDERS,
  type MinutesLabels,
  meetingReportCardPolicyOf,
  noteAcknowledgementScopeOf,
  type PaperRegisterPolicy,
  PEOPLE_PUBLISH_RULES,
  type PersonalMinutesPolicy,
  type PlanSignatureChannelPolicy,
  type PlanSignaturePolicy,
  type PlanSignNoticePolicy,
  type PreservationMode,
  type PreservationPolicy,
  PUSH_DETAILS,
  type PublicNoticeKind,
  type PublicOrganigramChoice,
  type PublishedOutcomeRules,
  type PublishPolicy,
  type PushDetail,
  planSignatureChannelsOf,
  publicationDaysByKind,
  type QuorumRule,
  REGISTER_OVERRIDE_ROLES,
  REPORT_HOUR_ROUNDINGS,
  type RecoveryOptOutPolicy,
  type RefundPolicy,
  type ReportHourRounding,
  type RiskThresholds,
  type Role,
  rolesWith,
  SCHOOL_PUBLISH_RULES,
  type SegnaturaCodes,
  STAFF_CERTIFICATE_FORMS,
  STAFF_CERTIFICATE_SIGNERS,
  STAFF_EMPLOYMENT_GROUPS,
  STAFF_REQUEST_KINDS,
  type StaffAbsenceRules,
  type StaffAttendancePolicy,
  type StaffCertificatePolicy,
  type StaffDeciderPolicy,
  type StaffLeaveRules,
  type StaffRequestChannelPolicy,
  type StudentAthleteOptions,
  SUPPORT_COURSE_KINDS,
  SUSPENSION_READINGS,
  type SubjectAbsenceOptions,
  type SubstitutionSignaturePolicy,
  type SuspensionReading,
  secondFactorRolesOf,
  signatureChannelOf,
  TEXTBOOK_EXPORT_SEPARATORS,
  type TextbookExportSeparator,
  type TextbookLoanPolicy,
  type TieRule,
} from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { badRequest, unprocessable } from '../common/api-errors';

type School = typeof schools.$inferSelect;
type SchoolUpdate = Partial<typeof schools.$inferInsert>;

/**
 * A group of criteria of the school: how it reads from the `schools` row and how it is written.
 * Every group is read by the staff and changed by the presidenza (`school-settings.service.ts`),
 * unless `writers` narrows who may change it.
 */
export interface CriteriaGroup<T> {
  action: string;
  /** Who may change the group; the presidenza when absent. */
  writers?: readonly Role[];
  read: (school: School) => T;
  write: (input: T) => SchoolUpdate;
  /** A rule of the domain the input must meet beyond its schema: throws an API error. */
  check?: (input: T) => void;
  /** A check that reads the school (a person named must be of the school): throws an API error. */
  verify?: (tx: TenantTransaction, input: T) => Promise<void>;
  /** The group guards the sessions themselves: changing it wants a recent sign-in (SEC-5). */
  recentSignIn?: boolean;
  /**
   * Fields of the group that only some of its writers may change (a writer must not lift a
   * control on themselves): a change by anyone else is refused; the same value passes.
   */
  restricted?: { [K in keyof T]?: readonly Role[] };
}

export const SCRUTINY: CriteriaGroup<ScrutinySettings> = {
  action: 'school.scrutiny_settings',
  read: (s) => ({
    gradeProposalThreshold: Number(s.gradeProposalThreshold),
    maxDebtSubjects: s.maxDebtSubjects,
    recomputeKeepsEdited: s.scrutinyRecomputeKeepsEdited,
  }),
  write: (i) => ({
    gradeProposalThreshold: i.gradeProposalThreshold.toFixed(2),
    maxDebtSubjects: i.maxDebtSubjects,
    // Left out by an older client: the school's choice stays (undefined is not written).
    scrutinyRecomputeKeepsEdited: i.recomputeKeepsEdited,
  }),
};

export const ORGANISATION: CriteriaGroup<OrganisationSettings> = {
  action: 'school.organisation_settings',
  read: (s) => ({
    convocationNoticeDays: s.convocationNoticeDays,
    studentsPerCompanion: s.studentsPerCompanion,
    tripDisabilityCompanionRatio: s.tripDisabilityCompanionRatio,
  }),
  write: (i) => ({
    convocationNoticeDays: i.convocationNoticeDays,
    studentsPerCompanion: i.studentsPerCompanion,
    // Left out by an older client: it stays as it is (undefined is not written).
    tripDisabilityCompanionRatio: i.tripDisabilityCompanionRatio,
  }),
};

/**
 * The notice of the regulations by kind of body: a kind left out uses the school's notice
 * (ORGANISATION). Writing replaces the whole map.
 */
export const CONVOCATION: CriteriaGroup<ConvocationSettings> = {
  action: 'school.convocation_settings',
  read: (s) => ({ noticeDaysByKind: knownNoticeByKind(s.convocationNoticeByKind) }),
  write: (i) => ({ convocationNoticeByKind: knownNoticeByKind(i.noticeDaysByKind) }),
};

/** The notice of convocations in the school of the transaction, for `noticeDaysFor`. */
export async function convocationNoticeOf(tx: TenantTransaction): Promise<ConvocationNoticeRules> {
  const school = await schoolOf(tx);
  if (!school) return DEFAULT_CONVOCATION_NOTICE_RULES;
  return {
    defaultDays: school.convocationNoticeDays,
    byKind: CONVOCATION.read(school).noticeDaysByKind,
  };
}

export const RISK: CriteriaGroup<RiskSettings> = {
  action: 'school.risk_settings',
  read: (s) => ({
    absenceShare: Number(s.riskAbsenceShare),
    gradeDrop: Number(s.riskGradeDrop),
    disciplinaryNotes: s.riskDisciplinaryNotes,
    insufficientSubjects: s.riskInsufficientSubjects,
    attendanceWarningShare: Number(s.attendanceWarningShare),
    dropoutAudience: s.riskDropoutAudience as DropoutRiskAudience,
  }),
  write: (i) => ({
    riskAbsenceShare: i.absenceShare.toFixed(2),
    riskGradeDrop: i.gradeDrop.toFixed(1),
    riskDisciplinaryNotes: i.disciplinaryNotes,
    riskInsufficientSubjects: i.insufficientSubjects,
    // Older clients do not send it: the school keeps the share it has.
    ...(i.attendanceWarningShare === undefined
      ? {}
      : { attendanceWarningShare: i.attendanceWarningShare.toFixed(2) }),
    // Left out by an older client: the school's choice stays (undefined is not written).
    riskDropoutAudience: i.dropoutAudience,
  }),
};

export const HOURS: CriteriaGroup<HoursSettings> = {
  action: 'school.hours_settings',
  read: (s) => ({
    civicEducationHours: Math.round(s.civicEducationMinutes / 60),
    orientationHours: Math.round(s.orientationMinutes / 60),
  }),
  write: (i) => ({
    civicEducationMinutes: i.civicEducationHours * 60,
    orientationMinutes: i.orientationHours * 60,
  }),
};

export const GRADE_SCALE: CriteriaGroup<GradeScaleSettings> = {
  action: 'school.grade_scale_settings',
  read: (s) => ({ plusValue: Number(s.gradePlusValue), minusValue: Number(s.gradeMinusValue) }),
  write: (i) => ({
    gradePlusValue: i.plusValue.toFixed(2),
    gradeMinusValue: i.minusValue.toFixed(2),
  }),
};

export const DELIBERATIONS: CriteriaGroup<DeliberationSettings> = {
  action: 'school.deliberation_settings',
  read: (s) => ({
    allMembersFor: [...s.quorumAllKinds].sort(),
    tieRule: s.tieRule as TieRule,
    blankBallotsRule: s.blankBallotsRule as BlankBallotsRule,
    publicRegisterFor: [...s.publicRegisterBodyKinds].sort(),
  }),
  write: (i) => ({
    quorumAllKinds: [...new Set(i.allMembersFor)].sort(),
    tieRule: i.tieRule,
    ...(i.blankBallotsRule ? { blankBallotsRule: i.blankBallotsRule } : {}),
    // Left out by a client that does not know it yet: the school's choice stays.
    ...(i.publicRegisterFor
      ? { publicRegisterBodyKinds: [...new Set(i.publicRegisterFor)].sort() }
      : {}),
  }),
};

export const STAFF_LEAVE: CriteriaGroup<StaffLeaveSettings> = {
  action: 'school.staff_leave_settings',
  read: (s) => ({
    holidayDaysPerYear: s.staffHolidayDays,
    personalDaysPerYear: s.staffPersonalDays,
    law104DaysPerMonth: s.staffLaw104DaysPerMonth,
    shortPermitMaxMinutes: s.staffShortPermitMaxMinutes,
    shortPermitMinutesPerYear: s.staffShortPermitMinutesPerYear,
    noticeDays: s.staffNoticeDays,
    // Between paper and register (HYB-9): a value the register no longer knows reads as both.
    submissionChannel: actChannelOf(s.staffRequestSubmission),
    decisionChannel: actChannelOf(s.staffRequestDecision),
  }),
  write: (i) => ({
    staffHolidayDays: i.holidayDaysPerYear,
    staffPersonalDays: i.personalDaysPerYear,
    staffLaw104DaysPerMonth: i.law104DaysPerMonth,
    staffShortPermitMaxMinutes: i.shortPermitMaxMinutes,
    staffShortPermitMinutesPerYear: i.shortPermitMinutesPerYear,
    staffNoticeDays: i.noticeDays,
    // Left out by an older client: the school's choice stays (undefined is not written).
    staffRequestSubmission: i.submissionChannel,
    staffRequestDecision: i.decisionChannel,
  }),
};

/**
 * Presenze del personale (PERS-13): the paper sign-in sheet, the clock-ins of a reader or both,
 * and how a day turns into minutes owed or overtime. Bargained in the school (contrattazione
 * integrativa): the presidenza and the DSGA, who organises the ATA service, change it.
 */
export const STAFF_ATTENDANCE: CriteriaGroup<StaffAttendanceSettings> = {
  action: 'school.staff_attendance_settings',
  writers: ['principal', 'vice_principal', 'ds_collaborator', 'dsga'],
  // The DSGA is the office whose own hours `selfRecording` would let through (SEC-14): only the
  // presidenza lifts that control.
  restricted: { selfRecording: rolesWith('presidenza') },
  read: (s) => ({
    recording: clockRecordingOf(s.staffClockRecording),
    toleranceMinutes: s.staffToleranceMinutes,
    overtimeMinimumMinutes: s.staffOvertimeMinimumMinutes,
    overtimeBlockMinutes: s.staffOvertimeBlockMinutes,
    offClosureKinds: knownClosureKinds(s.staffOffClosureKinds),
    selfRecording: s.staffSelfRecording,
  }),
  write: (i) => ({
    staffClockRecording: i.recording,
    staffToleranceMinutes: i.toleranceMinutes,
    staffOvertimeMinimumMinutes: i.overtimeMinimumMinutes,
    staffOvertimeBlockMinutes: i.overtimeBlockMinutes,
    staffOffClosureKinds: knownClosureKinds(i.offClosureKinds),
    // Left out by an older client: the school's choice stays (undefined is not written).
    staffSelfRecording: i.selfRecording,
  }),
};

/**
 * Nobody records their own presence or hours (SEC-14): a clock-in, the closing of a month, an
 * entry of the hour bank about oneself, or their annulment, is refused with `own_record` unless
 * the school allows it (`selfRecording` of STAFF_ATTENDANCE, false by default).
 */
export async function requireNotOwnRecord(
  tx: TenantTransaction,
  actorId: string,
  personId: string,
): Promise<void> {
  if (actorId !== personId) return;
  if (await selfRecordingAllowed(tx)) return;
  throw badRequest(
    'own_record',
    'Le proprie presenze e le proprie ore le registra un’altra persona dell’ufficio.',
  );
}

/** Whether the school lets the office record its own presence and hours (SEC-14). */
export async function selfRecordingAllowed(tx: TenantTransaction): Promise<boolean> {
  return (await schoolOf(tx))?.staffSelfRecording ?? false;
}

/** The presence rules of the school of the transaction, for `attendanceDay`. */
export async function staffAttendancePolicyOf(
  tx: TenantTransaction,
): Promise<StaffAttendancePolicy> {
  const school = await schoolOf(tx);
  return school ? STAFF_ATTENDANCE.read(school) : { ...DEFAULT_STAFF_ATTENDANCE_POLICY };
}

/** Where the school takes the requests of the personnel and their decisions (HYB-9). */
export async function staffRequestChannelPolicyOf(
  tx: TenantTransaction,
): Promise<StaffRequestChannelPolicy> {
  const school = await schoolOf(tx);
  if (!school) return { ...DEFAULT_STAFF_REQUEST_CHANNEL_POLICY };
  const { submissionChannel, decisionChannel } = STAFF_LEAVE.read(school);
  return {
    submission: submissionChannel ?? DEFAULT_STAFF_REQUEST_CHANNEL_POLICY.submission,
    decision: decisionChannel ?? DEFAULT_STAFF_REQUEST_CHANNEL_POLICY.decision,
  };
}

export const TEXTBOOK_CAPS: CriteriaGroup<TextbookCapsSettings> = {
  action: 'school.textbook_caps_settings',
  read: (s) => ({
    capsCents: s.textbookCapsCents.map((c) => (c > 0 ? c : null)),
    tolerancePercent: s.textbookCapTolerancePercent,
    mixedReductionPercent: s.textbookMixedReductionPercent,
    digitalReductionPercent: s.textbookDigitalReductionPercent,
  }),
  write: (i) => ({
    textbookCapsCents: i.capsCents.map((c) => c ?? 0),
    textbookCapTolerancePercent: i.tolerancePercent,
    // Left out by an older client: the reductions stay as they are.
    ...(i.mixedReductionPercent !== undefined
      ? { textbookMixedReductionPercent: i.mixedReductionPercent }
      : {}),
    ...(i.digitalReductionPercent !== undefined
      ? { textbookDigitalReductionPercent: i.digitalReductionPercent }
      : {}),
  }),
};

/** The book list of students and families (TXT-2). */
export const TEXTBOOK_LIST: CriteriaGroup<TextbookListSettings> = {
  action: 'school.textbook_list_settings',
  read: (s) => ({
    familiesSeeRecommended: s.textbookFamiliesSeeRecommended,
    activationCodes: s.textbookActivationCodes,
  }),
  write: (i) => ({
    textbookFamiliesSeeRecommended: i.familiesSeeRecommended,
    textbookActivationCodes: i.activationCodes,
  }),
};

/** What the school chose about the book list of students and families. */
export async function bookListOptionsOf(tx: TenantTransaction): Promise<BookListOptions> {
  const school = await schoolOf(tx);
  return school ? TEXTBOOK_LIST.read(school) : DEFAULT_BOOK_LIST_OPTIONS;
}
/**
 * How the school lends its books (TXT-3): the ranking criteria its bodies deliberated, the ISEE
 * above which a request is not admitted and what happens to one without ISEE, the day books go
 * back by. A criterion the register no
 * longer knows is skipped rather than breaking the ranking.
 */
export const TEXTBOOK_LOAN: CriteriaGroup<TextbookLoanSettings> = {
  action: 'school.textbook_loan_settings',
  read: (s) => ({
    criteria: s.textbookLoanCriteria.filter(
      (c) => checkLoanCriteria([c]).ok,
    ) as TextbookLoanSettings['criteria'],
    iseeMaxCents: s.textbookLoanIseeMaxCents,
    // A value the register no longer knows reads as the default, 'exclude'.
    missingIsee: s.textbookLoanMissingIsee === 'last' ? 'last' : 'exclude',
    returnBy: s.textbookLoanReturnBy,
  }),
  write: (i) => ({
    textbookLoanCriteria: [...i.criteria],
    textbookLoanIseeMaxCents: i.iseeMaxCents,
    textbookLoanMissingIsee: i.missingIsee,
    textbookLoanReturnBy: i.returnBy,
  }),
  check: (i) => {
    if (!isReturnByDay(i.returnBy))
      throw badRequest(
        'invalid_return_day',
        'Il giorno di restituzione non esiste ogni anno: scegli un giorno e un mese validi (non il 29 febbraio).',
      );
  },
};

/**
 * The adopted books on the school's public page and in the CSV of the adoptions (TXT-4). A
 * separator the register does not know (written by a newer version) reads as its suggestion.
 */
export const TEXTBOOK_PUBLICATION: CriteriaGroup<TextbookPublicationSettings> = {
  action: 'school.textbook_publication_settings',
  read: (s) => ({
    published: s.textbookPublicLists,
    showPrices: s.textbookPublicPrices,
    showRecommended: s.textbookPublicRecommended,
    exportSeparator: (TEXTBOOK_EXPORT_SEPARATORS as readonly string[]).includes(
      s.textbookExportSeparator,
    )
      ? (s.textbookExportSeparator as TextbookExportSeparator)
      : DEFAULT_TEXTBOOK_PUBLICATION.exportSeparator,
  }),
  write: (i) => ({
    textbookPublicLists: i.published,
    textbookPublicPrices: i.showPrices,
    textbookPublicRecommended: i.showRecommended,
    textbookExportSeparator: i.exportSeparator,
  }),
};

export const TRIPS: CriteriaGroup<TripSettings> = {
  action: 'school.trip_settings',
  read: (s) => ({
    classAwayPercent: s.tripClassAwayPercent,
    companionCommitment: actChannelOf(s.tripCompanionCommitment),
    approvalNeedsCommitment: s.tripApprovalNeedsCommitment,
  }),
  // Left out by an older client: the school's choice stays (undefined is not written).
  write: (i) => ({
    tripClassAwayPercent: i.classAwayPercent,
    tripCompanionCommitment: i.companionCommitment,
    tripApprovalNeedsCommitment: i.approvalNeedsCommitment,
  }),
};

/** Where the companions take on the duty of supervision, and whether the approval waits (HYB-2). */
export async function companionCommitmentPolicyOf(
  tx: TenantTransaction,
): Promise<CompanionCommitmentPolicy> {
  const school = await schoolOf(tx);
  if (!school) return { ...DEFAULT_COMPANION_COMMITMENT_POLICY };
  return {
    channel: actChannelOf(school.tripCompanionCommitment),
    beforeApproval: school.tripApprovalNeedsCommitment,
  };
}

/**
 * Forms between paper and register (HYB-2): where the families answer, in the register, on the
 * printed slip recorded by the office, or both. A value the register no longer knows reads as both.
 */
export const CONSENT_CHANNELS: CriteriaGroup<ConsentChannelSettings> = {
  action: 'school.consent_channel_settings',
  read: (s) => ({ answer: actChannelOf(s.consentAnswerChannel) }),
  write: (i) => ({ consentAnswerChannel: i.answer }),
};

/** Where the forms of the school are answered (HYB-2). */
export async function consentAnswerChannelOf(tx: TenantTransaction): Promise<ActChannel> {
  const school = await schoolOf(tx);
  return school ? actChannelOf(school.consentAnswerChannel) : DEFAULT_CONSENT_ANSWER_CHANNEL;
}

/**
 * The rules of bookings of rooms and resources (RES-1): the longest one, the most weeks of a
 * weekly one, whether the timetable blocks a resource, and who approves. An unknown approver
 * (written by a newer register) reads as the default.
 */
export const BOOKINGS: CriteriaGroup<BookingSettings> = {
  action: 'school.booking_settings',
  read: (s) => ({
    maxMinutes: s.bookingMaxMinutes,
    maxRepeatWeeks: s.bookingMaxRepeatWeeks,
    timetableBlocks: s.bookingTimetableBlocks,
    unknownBellBlocksDay: s.bookingUnknownBellBlocksDay,
    approvers: (BOOKING_APPROVERS as readonly string[]).includes(s.bookingApprovers)
      ? (s.bookingApprovers as BookingApprovers)
      : DEFAULT_BOOKING_RULES.approvers,
  }),
  write: (i) => ({
    bookingMaxMinutes: i.maxMinutes,
    bookingMaxRepeatWeeks: i.maxRepeatWeeks,
    bookingTimetableBlocks: i.timetableBlocks,
    bookingUnknownBellBlocksDay: i.unknownBellBlocksDay,
    bookingApprovers: i.approvers,
  }),
};

/** The booking rules of the school of the transaction, for `checkResourceBooking` and the rest. */
export async function bookingRulesOf(tx: TenantTransaction): Promise<BookingRules> {
  const school = await schoolOf(tx);
  return school ? BOOKINGS.read(school) : DEFAULT_BOOKING_RULES;
}

/**
 * How the cover dashboard ranks candidates: the school's criteria, first to last. A value the
 * register no longer knows is skipped rather than breaking the dashboard.
 */
export const COVER: CriteriaGroup<CoverSettings> = {
  action: 'school.cover_settings',
  read: (s) => ({ criteria: knownCriteria(s.coverCriteria) }),
  write: (i) => ({ coverCriteria: [...i.criteria] }),
};

/**
 * How the minutes the register knows become the whole hours of a proposed report (COMP-4).
 * Changed by who keeps the MOF accounts with the principal: the DSGA and the principal. A value
 * the register no longer knows reads as 'down': never an hour not done.
 */
export const COMPENSATION_REPORTS: CriteriaGroup<CompensationReportSettings> = {
  action: 'school.compensation_report_settings',
  writers: ['principal', 'dsga'],
  read: (s) => ({
    hourRounding: (REPORT_HOUR_ROUNDINGS as readonly string[]).includes(s.reportHourRounding)
      ? (s.reportHourRounding as ReportHourRounding)
      : DEFAULT_REPORT_HOUR_ROUNDING,
  }),
  write: (i) => ({ reportHourRounding: i.hourRounding }),
};

/** The rounding of proposed reports in the school of the transaction, for `suggestReport`. */
export async function reportHourRoundingOf(tx: TenantTransaction): Promise<ReportHourRounding> {
  const school = await schoolOf(tx);
  return school ? COMPENSATION_REPORTS.read(school).hourRounding : DEFAULT_REPORT_HOUR_ROUNDING;
}

/**
 * Who decides the requests of the personnel desk: the school's choice (CONF-1). A request keeps
 * the decider it had when submitted; a role the register no longer counts as ATA is skipped.
 */
export const STAFF_DECIDERS: CriteriaGroup<StaffDeciderSettings> = {
  action: 'school.staff_decider_settings',
  // The delegation is the principal's own act (D.Lgs. 165/2001, art. 25, c. 5): the vicario
  // must not grant it to himself, nor a collaborator move who decides.
  writers: ['principal'],
  read: (s) => ({
    ata: s.staffAtaDecider === 'principal' ? 'principal' : 'dsga',
    teachers: s.staffTeacherDecider === 'deputy' ? 'deputy' : 'principal',
    dsgaRoles: ATA_ROLES.filter((r) =>
      s.staffDsgaRoles.includes(r),
    ) as StaffDeciderSettings['dsgaRoles'],
    principalToldOfDelegated: s.staffPrincipalToldOfDelegated,
  }),
  write: (i) => ({
    staffAtaDecider: i.ata,
    staffTeacherDecider: i.teachers,
    staffDsgaRoles: ATA_ROLES.filter((r) => (i.dsgaRoles as readonly string[]).includes(r)),
    // Left out by an older client: it stays as it is (undefined is not written).
    staffPrincipalToldOfDelegated: i.principalToldOfDelegated,
  }),
};

/**
 * The principal's dated delegations (PERS-5): who may receive one and whether the act needs its
 * protocol number. Like the delegation itself, the principal's own choice. A role the register no
 * longer allows is skipped; none left reads as the vicario.
 */
export const DELEGATIONS: CriteriaGroup<DelegationSettings> = {
  action: 'school.delegation_settings',
  writers: ['principal'],
  read: (s) => {
    const roles = DELEGATE_ROLES.filter((r) => (s.delegateRoles as readonly string[]).includes(r));
    return {
      delegateRoles: roles.length > 0 ? roles : [...DEFAULT_DELEGATION_POLICY.delegateRoles],
      protocolRequired: s.delegationProtocolRequired,
    };
  },
  write: (i) => ({
    delegateRoles: DELEGATE_ROLES.filter((r) => i.delegateRoles.includes(r)),
    delegationProtocolRequired: i.protocolRequired,
  }),
};

/**
 * A student's own monte ore (TT-2): the reasons the school admits and whether the act is required.
 * A reason the register no longer knows is skipped.
 */
export const PERSONAL_MINUTES: CriteriaGroup<PersonalMinutesSettings> = {
  action: 'school.personal_minutes_settings',
  read: (s) => ({
    reasons: ANNUAL_MINUTES_REASONS.filter((r) => s.personalMinutesReasons.includes(r)),
    referenceRequired: s.personalMinutesReferenceRequired,
  }),
  write: (i) => ({
    personalMinutesReasons: ANNUAL_MINUTES_REASONS.filter((r) => i.reasons.includes(r)),
    personalMinutesReferenceRequired: i.referenceRequired,
  }),
};

/**
 * How the absences in the lessons of a subject count (REG-9) and whether the pagella shows them.
 * Defaults: the minutes count as they are; the pagella shows the hours per subject.
 */
export const SUBJECT_ABSENCES: CriteriaGroup<SubjectAbsenceSettings> = {
  action: 'school.subject_absence_settings',
  read: (s) => ({
    wholeLessonFromMinutes: s.subjectAbsenceWholeFromMinutes,
    shortCounts: s.subjectAbsenceShortCounts,
    reportCardShowsSubjects: s.reportCardSubjectAbsences,
  }),
  write: (i) => ({
    subjectAbsenceWholeFromMinutes: i.wholeLessonFromMinutes,
    subjectAbsenceShortCounts: i.shortCounts,
    reportCardSubjectAbsences: i.reportCardShowsSubjects,
  }),
};

/** How a lesson missed in part counts in the school of the transaction, for `subjectAbsences`. */
export async function subjectAbsenceOptionsOf(
  tx: TenantTransaction,
): Promise<SubjectAbsenceOptions> {
  const school = await schoolOf(tx);
  return school
    ? {
        wholeLessonFromMinutes: school.subjectAbsenceWholeFromMinutes,
        shortCounts: school.subjectAbsenceShortCounts,
      }
    : { ...DEFAULT_SUBJECT_ABSENCE_OPTIONS };
}

/** Whether the pagella shows the hours of absence per subject in the school of the transaction. */
export async function reportCardShowsSubjectAbsences(tx: TenantTransaction): Promise<boolean> {
  const school = await schoolOf(tx);
  return school ? school.reportCardSubjectAbsences : true;
}

/** The personal monte ore policy of the school of the transaction, for `checkPersonalAnnualMinutes`. */
export async function personalMinutesPolicyOf(
  tx: TenantTransaction,
): Promise<PersonalMinutesPolicy> {
  const school = await schoolOf(tx);
  return school ? PERSONAL_MINUTES.read(school) : DEFAULT_PERSONAL_MINUTES_POLICY;
}

/** The delegation policy of the school of the transaction. */
export async function delegationPolicyOf(tx: TenantTransaction): Promise<DelegationPolicy> {
  const school = await schoolOf(tx);
  return school ? DELEGATIONS.read(school) : DEFAULT_DELEGATION_POLICY;
}

/** Who decides the requests of the personnel in the school of the transaction. */
export async function staffDeciderPolicyOf(tx: TenantTransaction): Promise<StaffDeciderPolicy> {
  const school = await schoolOf(tx);
  if (!school) return DEFAULT_STAFF_DECIDER_POLICY;
  const read = STAFF_DECIDERS.read(school);
  return { ...read, principalToldOfDelegated: read.principalToldOfDelegated ?? false };
}

/**
 * Who may publish communications to each scope besides the administration (CONF-4). A value the
 * register no longer knows reads as 'admin': the narrowest rule, never a wider one. With them,
 * where the presa visione and the adhesion of a circular are taken (HYB-3): register, paper or
 * both; a value the register no longer knows reads as both, never narrower.
 */
export const COMMUNICATIONS: CriteriaGroup<CommunicationSettings> = {
  action: 'school.communication_settings',
  read: (s) => ({
    school: oneOf(s.publishSchoolRule, SCHOOL_PUBLISH_RULES),
    campus: oneOf(s.publishCampusRule, CAMPUS_PUBLISH_RULES),
    class: oneOf(s.publishClassRule, CLASS_PUBLISH_RULES),
    people: oneOf(s.publishPeopleRule, PEOPLE_PUBLISH_RULES),
    ...circularPaperPolicy(s),
  }),
  write: (i) => ({
    publishSchoolRule: i.school,
    publishCampusRule: i.campus,
    publishClassRule: i.class,
    publishPeopleRule: i.people,
    // Left out by an older client: stays as it is.
    ...(i.circularAcknowledgement ? { circularAcknowledgement: i.circularAcknowledgement } : {}),
    ...(i.circularAdhesion ? { circularAdhesion: i.circularAdhesion } : {}),
  }),
};

function circularPaperPolicy(s: School) {
  return {
    circularAcknowledgement: actChannelOf(s.circularAcknowledgement),
    circularAdhesion: actChannelOf(s.circularAdhesion),
  };
}

/** Where the school takes the presa visione and the adhesion of circulars (HYB-3). */
export async function circularPaperPolicyOf(tx: TenantTransaction): Promise<CircularPaperPolicy> {
  const school = await schoolOf(tx);
  if (!school) return { ...DEFAULT_CIRCULAR_PAPER_POLICY };
  const read = circularPaperPolicy(school);
  return { acknowledgement: read.circularAcknowledgement, adhesion: read.circularAdhesion };
}

function oneOf<const T extends readonly string[]>(stored: string, allowed: T): T[number] | 'admin' {
  return (allowed as readonly string[]).includes(stored) ? (stored as T[number]) : 'admin';
}

/** Who may publish to each scope in the school of the transaction, for `mayPublish`. */
export async function publishPolicyOf(tx: TenantTransaction): Promise<PublishPolicy> {
  const school = await schoolOf(tx);
  return school ? COMMUNICATIONS.read(school) : DEFAULT_PUBLISH_POLICY;
}

/**
 * Days an act stays on the albo by kind (the regulation of the school's albo). A kind never set
 * reads as the starting value of the domain; every kind is written, so the choice is explicit.
 */
export const ALBO: CriteriaGroup<AlboSettings> = {
  action: 'school.albo_settings',
  read: (s) => ({ daysByKind: publicationDaysByKind(s.alboPublicationDays ?? {}) }),
  write: (i) => ({ alboPublicationDays: publicationDaysByKind(i.daysByKind) }),
};

/** The days by kind of the school of the transaction, for `publicationDays`. */
export async function alboPublicationDaysOf(
  tx: TenantTransaction,
): Promise<Readonly<Record<PublicNoticeKind, number>>> {
  const school = await schoolOf(tx);
  return school ? ALBO.read(school).daysByKind : DEFAULT_PUBLICATION_DAYS;
}

/**
 * Which kinds of assessment count in the limits of the agenda (REG-6). Stored in the order of the
 * vocabulary, so the same choice reads the same however it was sent.
 */
export const ASSESSMENTS: CriteriaGroup<AssessmentSettings> = {
  action: 'school.assessment_settings',
  read: (s) => ({ countedKinds: inKindOrder(s.countedAssessmentKinds) }),
  write: (i) => ({ countedAssessmentKinds: inKindOrder(i.countedKinds) }),
};

/**
 * The paper of an assessment attached in the agenda (PRV-1): from when its teacher may show it to
 * the class, and whether the other teachers of the class read it before.
 */
export const ASSESSMENT_PAPERS: CriteriaGroup<AssessmentPaperSettings> = {
  action: 'school.assessment_paper_settings',
  read: (s) => ({
    release: s.assessmentPaperRelease,
    classTeachersRead: s.assessmentPaperClassTeachersRead,
  }),
  write: (i) => ({
    assessmentPaperRelease: i.release,
    assessmentPaperClassTeachersRead: i.classTeachersRead,
  }),
};

/** The school's choice on the papers of assessments, for `paperAccess` and `checkPaperRelease`. */
export async function assessmentPaperPolicyOf(
  tx: TenantTransaction,
): Promise<AssessmentPaperPolicy> {
  const school = await schoolOf(tx);
  return school ? ASSESSMENT_PAPERS.read(school) : DEFAULT_ASSESSMENT_PAPER_POLICY;
}

function inKindOrder(kinds: readonly string[]): AssessmentKind[] {
  return ASSESSMENT_KINDS.filter((k) => kinds.includes(k));
}

/**
 * What else the cover dashboard offers besides a substitute (SUB-6): anticipations, late entries,
 * early exits; whether the families and the students are told through the register; how who
 * anticipates signs the hour (SUB-8).
 */
export const COVER_OPTIONS: CriteriaGroup<CoverOptionsSettings> = {
  action: 'school.cover_options_settings',
  read: (s) => ({
    anticipations: s.coverAnticipations,
    lateEntries: s.coverLateEntries,
    earlyExits: s.coverEarlyExits,
    notifyFamilies: s.coverNotifyFamilies,
    anticipationSignature: knownAnticipationSignature(s.coverAnticipationSignature),
  }),
  write: (i) => ({
    coverAnticipations: i.anticipations,
    coverLateEntries: i.lateEntries,
    coverEarlyExits: i.earlyExits,
    coverNotifyFamilies: i.notifyFamilies,
    // Left out by a client written before SUB-8: the stored choice stays.
    ...(i.anticipationSignature ? { coverAnticipationSignature: i.anticipationSignature } : {}),
  }),
};

/**
 * The register of the class (REG-3): the days after a lesson in which who signed it may still
 * correct its topic. 0, the starting value, is the day of the lesson only. Where absences are
 * justified (HYB-4): register, paper (booklet, form) or both; a value the register no longer
 * knows reads as both. Left out of a request (clients before HYB-4), the choice stays.
 */
export const REGISTER: CriteriaGroup<RegisterSettings> = {
  action: 'school.register_settings',
  read: (s) => ({
    topicCorrectionDays: s.topicCorrectionDays,
    justificationChannel: actChannelOf(s.justificationChannel, DEFAULT_JUSTIFICATION_CHANNEL),
    // A role the register no longer allows is skipped: never a wider rule.
    annulOthersRoles: REGISTER_OVERRIDE_ROLES.filter((r) =>
      (s.registerOverrideRoles as readonly string[]).includes(r),
    ),
  }),
  write: (i) => ({
    topicCorrectionDays: i.topicCorrectionDays,
    ...(i.justificationChannel ? { justificationChannel: i.justificationChannel } : {}),
    // Left out by an older client: the school's choice stays.
    ...(i.annulOthersRoles
      ? {
          registerOverrideRoles: REGISTER_OVERRIDE_ROLES.filter((r) =>
            (i.annulOthersRoles as readonly string[]).includes(r),
          ),
        }
      : {}),
  }),
};

/** Where the school of the transaction takes justifications (HYB-4), for `checkJustification`. */
export async function justificationChannelOf(tx: TenantTransaction): Promise<ActChannel> {
  const school = await schoolOf(tx);
  return school
    ? actChannelOf(school.justificationChannel, DEFAULT_JUSTIFICATION_CHANNEL)
    : DEFAULT_JUSTIFICATION_CHANNEL;
}

/**
 * Supplenze between paper and register (SUB-7): where the substitute takes notice and where the
 * hour is signed. A value the register no longer knows reads as both, never narrower.
 */
export const SUBSTITUTION_SIGNATURES: CriteriaGroup<SubstitutionSignatureSettings> = {
  action: 'school.substitution_signature_settings',
  read: (s) => ({
    acknowledgement: signatureChannelOf(s.substitutionAcknowledgement),
    lessonSignature: signatureChannelOf(s.substitutionLessonSignature),
  }),
  write: (i) => ({
    substitutionAcknowledgement: i.acknowledgement,
    substitutionLessonSignature: i.lessonSignature,
  }),
};

/**
 * Who signs the plans of a student of age (PLAN-5): the student alone, or the student and the
 * guardians who still see the record. A value the register no longer knows reads as the default.
 */
export const PLAN_SIGNATURES: CriteriaGroup<PlanSignatureSettings> = {
  action: 'school.plan_signature_settings',
  read: (s) => ({ adultSigners: adultPlanSignersOf(s.adultPlanSigners) }),
  write: (i) => ({ adultPlanSigners: i.adultSigners }),
};

/** The school's choice on who signs for a student of age, for `planSignerRole`. */
export async function planSignaturePolicyOf(tx: TenantTransaction): Promise<PlanSignaturePolicy> {
  const school = await schoolOf(tx);
  return school ? PLAN_SIGNATURES.read(school) : { ...DEFAULT_PLAN_SIGNATURE_POLICY };
}

/**
 * Three acts of the family between paper and register (HYB-5): the pickup delegation, the
 * request of a standing permission, the request of an early exit; and who decides the early
 * exit. A value the register no longer knows reads as the default, never narrower.
 */
export const FAMILY_ACTS: CriteriaGroup<FamilyActSettings> = {
  action: 'school.family_act_settings',
  read: (s) => ({
    pickupDelegation: actChannelOf(s.pickupDelegationChannel),
    standingPermission: actChannelOf(s.standingPermissionChannel),
    earlyExit: actChannelOf(s.earlyExitChannel),
    earlyExitDeciders: earlyExitDecidersOf(s.earlyExitDeciders),
  }),
  write: (i) => ({
    pickupDelegationChannel: i.pickupDelegation,
    standingPermissionChannel: i.standingPermission,
    earlyExitChannel: i.earlyExit,
    earlyExitDeciders: i.earlyExitDeciders,
  }),
};

/** The school's choice for the acts of the family, for the requests and the delegations. */
export async function familyActPolicyOf(tx: TenantTransaction): Promise<FamilyActPolicy> {
  const school = await schoolOf(tx);
  return school ? FAMILY_ACTS.read(school) : { ...DEFAULT_FAMILY_ACT_POLICY };
}

/**
 * Disciplinary measures and notes between paper and register (HYB-8): where the family takes
 * notice of a measure, where an appeal is presented, where the «visto» of a note is given, and
 * for which notes. A value the register no longer knows reads as both, never narrower.
 */
export const DISCIPLINE_PAPER: CriteriaGroup<DisciplinePaperSettings> = {
  action: 'school.discipline_paper_settings',
  read: (s) => ({
    measureNotice: actChannelOf(s.disciplineMeasureNotice),
    appeal: actChannelOf(s.disciplineAppeal),
    noteAcknowledgement: actChannelOf(s.noteAcknowledgement),
    noteAcknowledgementScope: noteAcknowledgementScopeOf(s.noteAcknowledgementScope),
  }),
  write: (i) => ({
    disciplineMeasureNotice: i.measureNotice,
    disciplineAppeal: i.appeal,
    noteAcknowledgement: i.noteAcknowledgement,
    noteAcknowledgementScope: i.noteAcknowledgementScope,
  }),
};

/** The school's choice on paper and register for discipline and notes (HYB-8). */
export async function disciplinePaperPolicyOf(
  tx: TenantTransaction,
): Promise<DisciplinePaperPolicy> {
  const school = await schoolOf(tx);
  return school ? DISCIPLINE_PAPER.read(school) : { ...DEFAULT_DISCIPLINE_PAPER_POLICY };
}

/** The school's choice on paper and register for substitutions, for `substitutionProgress`. */
export async function substitutionSignaturePolicyOf(
  tx: TenantTransaction,
): Promise<SubstitutionSignaturePolicy> {
  const school = await schoolOf(tx);
  return school
    ? SUBSTITUTION_SIGNATURES.read(school)
    : { ...DEFAULT_SUBSTITUTION_SIGNATURE_POLICY };
}

/**
 * PEI, PDP, PFI and PFP between paper and register (HYB-6): where the families sign each kind of
 * plan, and when a version counts as signed. Unknown stored values read as the defaults.
 */
export const PLAN_SIGNATURE_CHANNELS: CriteriaGroup<PlanSignatureChannelSettings> = {
  action: 'school.plan_signature_channel_settings',
  read: (s) =>
    planSignatureChannelsOf({
      pei: s.planSignaturePei,
      pdp: s.planSignaturePdp,
      pfi: s.planSignaturePfi,
      pfp: s.planSignaturePfp,
      quorum: s.planSignatureQuorum,
    }),
  write: (i) => ({
    planSignaturePei: i.pei,
    planSignaturePdp: i.pdp,
    planSignaturePfi: i.pfi,
    planSignaturePfp: i.pfp,
    planSignatureQuorum: i.quorum,
  }),
};

/** The school's choice on paper and register for the plans, for `planSignatureStatus`. */
export async function planSignatureChannels(
  tx: TenantTransaction,
): Promise<PlanSignatureChannelPolicy> {
  const school = await schoolOf(tx);
  return school ? PLAN_SIGNATURE_CHANNELS.read(school) : { ...DEFAULT_PLAN_SIGNATURE_CHANNELS };
}

/**
 * Collegial bodies and scrutini between paper and register (HYB-7): where the attendance of a
 * meeting is taken, where the minutes and the tabellone are signed, and whether every teacher of
 * the council signs the tabellone. A value the register no longer knows reads as both.
 */
export const COLLEGIAL_SIGNATURES: CriteriaGroup<CollegialSignatureSettings> = {
  action: 'school.collegial_signature_settings',
  read: (s) =>
    collegialSignaturePolicyOf({
      attendance: s.bodyAttendanceChannel,
      minutes: s.bodyMinutesChannel,
      board: s.scrutinyBoardChannel,
      boardTeachersSign: s.scrutinyBoardTeachersSign,
    }),
  write: (i) => ({
    bodyAttendanceChannel: i.attendance,
    bodyMinutesChannel: i.minutes,
    scrutinyBoardChannel: i.board,
    scrutinyBoardTeachersSign: i.boardTeachersSign,
  }),
};

/** The school's choice on paper and register for collegial acts (HYB-7). */
export async function collegialSignaturePolicyOfSchool(
  tx: TenantTransaction,
): Promise<CollegialSignaturePolicy> {
  const school = await schoolOf(tx);
  return school ? COLLEGIAL_SIGNATURES.read(school) : { ...DEFAULT_COLLEGIAL_SIGNATURE_POLICY };
}

/**
 * Meetings and report cards between paper and register (HYB-10): where a meeting is booked and
 * where the pagella is received. A value the register no longer knows reads as both.
 */
export const MEETING_REPORT_CARDS: CriteriaGroup<MeetingReportCardSettings> = {
  action: 'school.meeting_report_card_settings',
  read: (s) =>
    meetingReportCardPolicyOf({
      meetingBooking: s.meetingBookingChannel,
      reportCardReceipt: s.reportCardReceiptChannel,
    }),
  write: (i) => ({
    meetingBookingChannel: i.meetingBooking,
    reportCardReceiptChannel: i.reportCardReceipt,
  }),
};

/** The school's choice on paper and register for meetings and report cards (HYB-10). */
export async function schoolMeetingReportCardPolicy(
  tx: TenantTransaction,
): Promise<MeetingReportCardPolicy> {
  const school = await schoolOf(tx);
  return school ? MEETING_REPORT_CARDS.read(school) : { ...DEFAULT_MEETING_REPORT_CARD_POLICY };
}

/**
 * The class register on paper (HYB-11): where the teacher signs the hour (the register only until
 * the school chooses, as before) and who saves the roll call at the assembly point (both). A
 * value the register no longer knows reads as its starting value.
 */
export const PAPER_REGISTER: CriteriaGroup<PaperRegisterSettings> = {
  action: 'school.paper_register_settings',
  read: (s) => ({
    lessonSignature: actChannelOf(
      s.lessonSignatureChannel,
      DEFAULT_PAPER_REGISTER_POLICY.lessonSignature,
    ),
    evacuationRollCall: actChannelOf(
      s.evacuationRollCallChannel,
      DEFAULT_PAPER_REGISTER_POLICY.evacuationRollCall,
    ),
  }),
  write: (i) => ({
    lessonSignatureChannel: i.lessonSignature,
    evacuationRollCallChannel: i.evacuationRollCall,
  }),
};

/** The school's choice on paper and register for the class register, for `hourProgress`. */
export async function paperRegisterPolicyOf(tx: TenantTransaction): Promise<PaperRegisterPolicy> {
  const school = await schoolOf(tx);
  return school ? PAPER_REGISTER.read(school) : { ...DEFAULT_PAPER_REGISTER_POLICY };
}

/** The window for correcting topics in the school of the transaction, for `checkTopicCorrection`. */
export async function topicCorrectionDaysOf(tx: TenantTransaction): Promise<number> {
  const school = await schoolOf(tx);
  return school ? school.topicCorrectionDays : DEFAULT_TOPIC_CORRECTION_DAYS;
}

/**
 * The day's cover sheet of the ATA personnel (SUB-9): which ATA profiles see it, for their plesso
 * or the whole school, whether they may mark «classe vigilata da me», whether the links per
 * plesso without an account work. A profile the register no longer knows is skipped.
 */
export const COVER_SHEET: CriteriaGroup<CoverSheetSettings> = {
  action: 'school.cover_sheet_settings',
  read: (s) => {
    const policy = coverSheetPolicyOf({
      profiles: s.coverSheetProfiles,
      scope: s.coverSheetScope,
      supervision: s.coverSheetSupervision,
      publicLinks: s.coverSheetPublicLinks,
    });
    return { ...policy, profiles: [...policy.profiles] };
  },
  write: (i) => ({
    coverSheetProfiles: [...new Set(i.profiles)],
    coverSheetScope: i.scope,
    coverSheetSupervision: i.supervision,
    coverSheetPublicLinks: i.publicLinks,
  }),
  check: (i) => {
    if (!checkCoverSheetPolicy(i).ok)
      throw badRequest(
        'not_an_ata_profile',
        'Il foglio delle supplenze si dà solo ai profili del personale ATA.',
      );
  },
};

/** The choice on the day's cover sheet of the school of the transaction (SUB-9). */
export async function coverSheetPolicyOfSchool(tx: TenantTransaction): Promise<CoverSheetPolicy> {
  const school = await schoolOf(tx);
  return school ? COVER_SHEET.read(school) : { ...DEFAULT_COVER_SHEET_POLICY };
}

/** The cover options of the school of the transaction, for the dashboard. */
export async function coverOptionsOf(tx: TenantTransaction): Promise<CoverOptions> {
  const school = await schoolOf(tx);
  if (!school) return { ...DEFAULT_COVER_OPTIONS };
  const options = COVER_OPTIONS.read(school);
  return {
    ...options,
    anticipationSignature:
      options.anticipationSignature ?? DEFAULT_COVER_OPTIONS.anticipationSignature,
  };
}

/**
 * Who leaves when the class leaves early (SUB-10): whether a minor needs a guardian's visto of
 * the notice, where the visto is taken (register, diary, both), and whether the exit of a minor
 * without it is refused or recorded with a warning. A stored value the register no longer knows
 * reads as the widest channel and as refuse, never a looser rule.
 */
export const CLASS_EXIT_CLEARANCE: CriteriaGroup<ClassExitClearanceSettings> = {
  action: 'school.class_exit_clearance_settings',
  read: (s) => ({
    requireVisto: s.classExitVistoRequired,
    vistoChannel: actChannelOf(s.classExitVistoChannel),
    withoutVisto: exitWithoutVistoOf(s.classExitWithoutVisto),
  }),
  write: (i) => ({
    classExitVistoRequired: i.requireVisto,
    classExitVistoChannel: i.vistoChannel,
    classExitWithoutVisto: i.withoutVisto,
  }),
};

/** The choice on who leaves with the class of the school of the transaction (SUB-10). */
export async function classExitClearanceOf(tx: TenantTransaction): Promise<ExitClearancePolicy> {
  const school = await schoolOf(tx);
  return school ? CLASS_EXIT_CLEARANCE.read(school) : { ...DEFAULT_EXIT_CLEARANCE_POLICY };
}

function knownCriteria(stored: readonly string[]): CoverCriterion[] {
  const known = stored.filter((c) => checkCoverCriteria([c]).ok);
  return [...new Set(known)] as CoverCriterion[];
}

/**
 * The school's model of the minutes of a scrutinio and the words of the outcomes (CONF-10). Not
 * yet chosen (null), or a word the register added later and the school never set: the register's
 * suggestion. A choice equal to the suggestion is stored as is.
 */
export const SCRUTINY_MINUTES: CriteriaGroup<ScrutinyMinutesSettings> = {
  action: 'school.scrutiny_minutes_settings',
  read: (s) => ({
    template: s.scrutinyMinutesTemplate ?? DEFAULT_MINUTES_TEMPLATE,
    labels: minutesLabels(s.scrutinyMinutesLabels),
  }),
  write: (i) => ({ scrutinyMinutesTemplate: i.template, scrutinyMinutesLabels: { ...i.labels } }),
  check: (i) => {
    const check = checkMinutesTemplate(i.template);
    if (check.ok) return;
    if (check.reason === 'unknown_placeholder')
      throw badRequest(
        'unknown_placeholder',
        `Il segnaposto {${check.placeholder}} non esiste: usa ${MINUTES_PLACEHOLDERS.map((p) => `{${p}}`).join(', ')}.`,
      );
    throw badRequest(
      'students_required',
      'Il modello deve contenere {students}: l’elenco degli esiti.',
    );
  },
};

/**
 * External tools of the school (PRV-2): how long the access of a tool lasts, and whether the
 * points of a grade proposal are kept for the teacher and the presidenza.
 */
export const CLIENT_ACCESS: CriteriaGroup<ClientAccessSettings> = {
  action: 'school.client_access_settings',
  read: (s) => ({ tokenMinutes: s.clientTokenMinutes, keepPoints: s.clientKeepPoints }),
  write: (i) => ({ clientTokenMinutes: i.tokenMinutes, clientKeepPoints: i.keepPoints }),
};

/**
 * The second factor (SEC-4): the roles that need the code of an authenticator app after the
 * password, here. Only roles with a password count; SPID and CIE need nothing more. Changed by
 * the presidenza, every change in audit_log; SchoolContextGuard applies it on every request.
 */
export const SECOND_FACTOR: CriteriaGroup<SecondFactorSettings> = {
  action: 'school.second_factor_settings',
  // Like the sign-in methods: an old session must not drop the second factor first (SEC-5).
  recentSignIn: true,
  read: (s) => ({
    requiredFor: secondFactorRolesOf(s.secondFactorRoles),
    defaultFor: [...DEFAULT_SECOND_FACTOR_ROLES].sort(),
  }),
  write: (i) => ({ secondFactorRoles: secondFactorRolesOf(i.requiredFor) }),
};

/**
 * Sessions and sign-in (SEC-3, SEC-5): the inactivity that closes a session, how recent a sign-in
 * must be for the sensitive actions, the counter of wrong passwords and who is told.
 */
export const SESSION: CriteriaGroup<SessionSettings> = {
  action: 'school.session_settings',
  // An old session must not widen `freshMinutes` first and then act as a fresh one.
  recentSignIn: true,
  read: (s) => ({
    idleMinutes: s.sessionIdleMinutes,
    freshMinutes: s.sessionFreshMinutes,
    lockoutThreshold: s.signInLockoutThreshold,
    lockoutSeconds: s.signInLockoutSeconds,
    lockoutNoticeRoles: s.signInLockoutNoticeRoles,
  }),
  write: (i) => ({
    sessionIdleMinutes: i.idleMinutes,
    sessionFreshMinutes: i.freshMinutes,
    signInLockoutThreshold: i.lockoutThreshold,
    signInLockoutSeconds: i.lockoutSeconds,
    signInLockoutNoticeRoles: [...new Set(i.lockoutNoticeRoles)],
  }),
};

/** The choices on external tools of the school of the transaction. */
export async function clientAccessOf(tx: TenantTransaction): Promise<ClientAccessOptions> {
  const school = await schoolOf(tx);
  return school ? CLIENT_ACCESS.read(school) : DEFAULT_CLIENT_ACCESS_OPTIONS;
}

/**
 * The school's scale of the judgements of religion and of the alternative activity (SCR-2).
 * Not yet chosen (null): the register's suggestion. Judgements already written keep their words.
 */
export const RELIGION_JUDGEMENTS: CriteriaGroup<ReligionJudgementSettings> = {
  action: 'school.religion_judgement_settings',
  read: (s) => ({ scale: s.religionJudgementScale ?? [...DEFAULT_RELIGION_JUDGEMENT_SCALE] }),
  write: (i) => {
    const check = checkJudgementScale(i.scale);
    return { religionJudgementScale: check.ok ? check.scale : i.scale };
  },
  check: (i) => {
    const check = checkJudgementScale(i.scale);
    if (check.ok) return;
    if (check.reason === 'duplicate')
      throw badRequest('duplicate_judgement', `Il giudizio «${check.voice}» è ripetuto.`);
    throw badRequest('judgement_scale_too_short', 'La scala ha almeno due giudizi.');
  },
};

/**
 * Student-athletes (PLAN-8): the sporting levels the school accepts (null = the register's
 * starting list), whether the sporting motive is only for recognised student-athletes, and the
 * motives for which accepting a justification proposes the derogation. A motive the register no
 * longer knows is skipped.
 */
export const STUDENT_ATHLETES: CriteriaGroup<StudentAthleteSettings> = {
  action: 'school.student_athlete_settings',
  read: (s) => ({
    sportLevels: s.sportLevels ?? [...DEFAULT_STUDENT_ATHLETE_OPTIONS.sportLevels],
    sportMotiveRequiresAthlete: s.sportMotiveRequiresAthlete,
    derogationMotives: s.derogationMotives.filter((m): m is JustificationMotive =>
      (JUSTIFICATION_MOTIVES as readonly string[]).includes(m),
    ),
  }),
  write: (i) => {
    const check = checkSportLevels(i.sportLevels);
    return {
      sportLevels: check.ok ? check.levels : [...i.sportLevels],
      sportMotiveRequiresAthlete: i.sportMotiveRequiresAthlete,
      derogationMotives: [...i.derogationMotives],
    };
  },
  check: (i) => {
    const check = checkSportLevels(i.sportLevels);
    if (check.ok) return;
    if (check.reason === 'duplicate_sport_level')
      throw badRequest('duplicate_sport_level', 'Un livello sportivo è ripetuto.');
    if (check.reason === 'too_many_sport_levels')
      throw badRequest('too_many_sport_levels', 'Al massimo 20 livelli sportivi.');
    throw badRequest('no_sport_levels', 'Serve almeno un livello sportivo.');
  },
};

/** The student-athlete options of the school of the transaction. */
export async function studentAthleteOptionsOf(
  tx: TenantTransaction,
): Promise<StudentAthleteOptions> {
  const school = await schoolOf(tx);
  return school ? STUDENT_ATHLETES.read(school) : DEFAULT_STUDENT_ATHLETE_OPTIONS;
}

/** The scale of the judgements of religion in the school of the transaction. */
export async function religionJudgementScaleOf(tx: TenantTransaction): Promise<readonly string[]> {
  const school = await schoolOf(tx);
  return school ? RELIGION_JUDGEMENTS.read(school).scale : DEFAULT_RELIGION_JUDGEMENT_SCALE;
}

/** The register's suggested model, shown next to the school's one to go back to it. */
export const DEFAULT_SCRUTINY_MINUTES: ScrutinyMinutesSettings = {
  template: DEFAULT_MINUTES_TEMPLATE,
  labels: DEFAULT_MINUTES_LABELS,
};

function minutesLabels(stored: Record<string, string> | null): MinutesLabels {
  const labels = { ...DEFAULT_MINUTES_LABELS };
  for (const key of Object.keys(labels) as (keyof MinutesLabels)[]) {
    const value = stored?.[key];
    if (typeof value === 'string' && value.trim()) labels[key] = value;
  }
  return labels;
}

/** The model of the minutes of the school of the transaction, for `scrutinyMinutesDraft`. */
export async function scrutinyMinutesOf(tx: TenantTransaction): Promise<ScrutinyMinutesSettings> {
  const school = await schoolOf(tx);
  return school ? SCRUTINY_MINUTES.read(school) : DEFAULT_SCRUTINY_MINUTES;
}

/**
 * The tabellone published to the families (SCR-3): how a suspended judgement reads there before
 * September and for how many days it stays visible. A value the register does not know (written
 * by a newer version) reads as the register's suggestion.
 */
export const TABELLONE: CriteriaGroup<TabelloneSettings> = {
  action: 'school.tabellone_settings',
  read: (s) => ({
    suspension: (SUSPENSION_READINGS as readonly string[]).includes(s.tabelloneSuspension)
      ? (s.tabelloneSuspension as SuspensionReading)
      : DEFAULT_PUBLISHED_OUTCOME_RULES.suspension,
    visibleDays: s.tabelloneVisibleDays,
  }),
  write: (i) => ({ tabelloneSuspension: i.suspension, tabelloneVisibleDays: i.visibleDays }),
};

/**
 * Refunds of paid notices (PAG-6): whether part of the amount may be given back and whether the
 * reference of the bank transfer is required. A criterion of the Consiglio d'istituto; the
 * presidenza records it.
 */
export const REFUNDS: CriteriaGroup<RefundSettings> = {
  action: 'school.refund_settings',
  read: (s) => ({
    partialAllowed: s.refundPartialAllowed,
    transferReferenceRequired: s.refundReferenceRequired,
  }),
  write: (i) => ({
    refundPartialAllowed: i.partialAllowed,
    refundReferenceRequired: i.transferReferenceRequired,
  }),
};

/** The refund policy of the school of the transaction, for `checkRefund`. */
export async function refundPolicyOf(tx: TenantTransaction): Promise<RefundPolicy> {
  const school = await schoolOf(tx);
  return school ? REFUNDS.read(school) : { ...DEFAULT_REFUND_POLICY };
}

/** The rules of the tabellone of the school of the transaction, for `publishedOutcome`. */
export async function publishedOutcomeRulesOf(
  tx: TenantTransaction,
): Promise<PublishedOutcomeRules> {
  const school = await schoolOf(tx);
  return school ? TABELLONE.read(school) : DEFAULT_PUBLISHED_OUTCOME_RULES;
}

/** The cover criteria of the school of the transaction, for `rankCandidates`. */
export async function coverCriteriaOf(tx: TenantTransaction): Promise<readonly CoverCriterion[]> {
  const school = await schoolOf(tx);
  return school ? COVER.read(school).criteria : DEFAULT_COVER_CRITERIA;
}

/** Participants with a disability per extra companion in the school of the transaction. */
export async function disabilityCompanionRatioOf(tx: TenantTransaction): Promise<number | null> {
  const school = await schoolOf(tx);
  return school ? school.tripDisabilityCompanionRatio : DEFAULT_DISABILITY_COMPANION_RATIO;
}

/** The spending caps of the books in the school of the transaction. */
export async function textbookCapsOf(tx: TenantTransaction): Promise<TextbookCapsSettings> {
  const school = await schoolOf(tx);
  return school
    ? TEXTBOOK_CAPS.read(school)
    : {
        capsCents: [null, null, null, null, null],
        tolerancePercent: 10,
        mixedReductionPercent: DEFAULT_FORMAT_REDUCTIONS.mixedPercent,
        digitalReductionPercent: DEFAULT_FORMAT_REDUCTIONS.digitalPercent,
      };
}

/** How the school of the transaction lends its books. */
export async function textbookLoanPolicyOf(tx: TenantTransaction): Promise<TextbookLoanPolicy> {
  const school = await schoolOf(tx);
  return school ? TEXTBOOK_LOAN.read(school) : DEFAULT_TEXTBOOK_LOAN_POLICY;
}

/** How the school of the transaction publishes and exports its adopted books. */
export async function textbookPublicationOf(
  tx: TenantTransaction,
): Promise<TextbookPublicationSettings> {
  const school = await schoolOf(tx);
  return school ? TEXTBOOK_PUBLICATION.read(school) : DEFAULT_TEXTBOOK_PUBLICATION;
}

/** The quorum, tie and blank-ballot rules of a kind of body in the school of the transaction. */
export async function deliberationRulesOf(
  tx: TenantTransaction,
  kind: BodyKind,
): Promise<{ quorumRule: QuorumRule; tieRule: TieRule; blankBallotsRule: BlankBallotsRule }> {
  const school = await schoolOf(tx);
  if (!school)
    return {
      quorumRule: DEFAULT_QUORUM_RULES[kind],
      tieRule: DEFAULT_TIE_RULE,
      blankBallotsRule: DEFAULT_BLANK_BALLOTS_RULE,
    };
  return {
    quorumRule: school.quorumAllKinds.includes(kind) ? 'all' : DEFAULT_QUORUM_RULES[kind],
    tieRule: school.tieRule as TieRule,
    blankBallotsRule: school.blankBallotsRule as BlankBallotsRule,
  };
}

/** The bodies whose register of deliberations the whole staff reads, for `isPublicRegister`. */
export async function publicRegisterKindsOf(tx: TenantTransaction): Promise<readonly BodyKind[]> {
  const school = await schoolOf(tx);
  return school ? school.publicRegisterBodyKinds : DEFAULT_PUBLIC_REGISTER_KINDS;
}

/** The CCNL limits of the school of the transaction, for `checkStaffRequest`. */
export async function staffLeaveRulesOf(tx: TenantTransaction): Promise<StaffLeaveRules> {
  const school = await schoolOf(tx);
  // The six days of ferie on lessons (PERS-7) are a rule of the CCNL, not a setting yet.
  if (!school) return DEFAULT_STAFF_LEAVE_RULES;
  const { submissionChannel: _s, decisionChannel: _d, ...limits } = STAFF_LEAVE.read(school);
  return { ...DEFAULT_STAFF_LEAVE_RULES, ...limits };
}

const STAFF_ABSENCE_REFUSALS = {
  illness_in_kinds:
    'La malattia ha regole proprie: non si mette tra i tipi trattenuti o che riducono.',
  bands_beyond_protection:
    'I giorni retribuiti non possono superare i giorni di conservazione del posto.',
} as const;

/** Kinds the register still knows, each once, in the register's order. */
const knownKinds = (value: unknown, fallback: readonly string[]) =>
  Array.isArray(value)
    ? STAFF_REQUEST_KINDS.filter((k) => value.includes(k))
    : STAFF_REQUEST_KINDS.filter((k) => fallback.includes(k));

/**
 * How the absences of the personnel count by kind of contract, and the decree (PERS-12): a
 * jsonb of `schools`, null until the presidenza changes it. A key missing or malformed reads as
 * the register's default, never as an error that would stop the personnel desk.
 */
export const STAFF_ABSENCES: CriteriaGroup<StaffAbsenceSettings> = {
  action: 'school.staff_absence_settings',
  read: (s) => staffAbsenceRulesFrom(s.staffAbsenceRules),
  write: (i) => ({ staffAbsenceRules: { ...i } }),
  check: (i) => {
    const check = checkStaffAbsenceRules(i);
    if (!check.ok) throw badRequest(check.reason, STAFF_ABSENCE_REFUSALS[check.reason]);
  },
};

function staffAbsenceRulesFrom(stored: Record<string, unknown> | null): StaffAbsenceSettings {
  const d = DEFAULT_STAFF_ABSENCE_RULES;
  const v = stored ?? {};
  const num = (x: unknown, fallback: number) =>
    typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x : fallback;
  const storedIllness = (v.illness ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const illness = Object.fromEntries(
    STAFF_EMPLOYMENT_GROUPS.map((g) => {
      const base = d.illness[g];
      const r = storedIllness[g] ?? {};
      const bands = Array.isArray(r.payBands)
        ? r.payBands.filter(
            (b): b is { days: number; percent: number } =>
              typeof b?.days === 'number' && typeof b?.percent === 'number',
          )
        : base.payBands;
      return [
        g,
        {
          windowMonths: num(r.windowMonths, base.windowMonths) || base.windowMonths,
          protectedDays: num(r.protectedDays, base.protectedDays),
          payBands: bands.map((b) => ({ days: b.days, percent: b.percent })),
        },
      ];
    }),
  ) as StaffAbsenceSettings['illness'];
  const preamble = Array.isArray(v.decreePreamble)
    ? v.decreePreamble.filter((l): l is string => typeof l === 'string')
    : [...d.decreePreamble];
  return {
    illness,
    illnessFirstDaysWithheld: num(v.illnessFirstDaysWithheld, d.illnessFirstDaysWithheld),
    withheldKinds: knownKinds(v.withheldKinds, d.withheldKinds),
    holidayReducingKinds: knownKinds(v.holidayReducingKinds, d.holidayReducingKinds),
    seniorityReducingKinds: knownKinds(v.seniorityReducingKinds, d.seniorityReducingKinds),
    unpaidIllnessReduces:
      typeof v.unpaidIllnessReduces === 'boolean' ? v.unpaidIllnessReduces : d.unpaidIllnessReduces,
    decreeOnApproval:
      typeof v.decreeOnApproval === 'boolean' ? v.decreeOnApproval : d.decreeOnApproval,
    decreePreamble: preamble,
  };
}

/** The counts and the decree of the school of the transaction, for `staffAbsenceCounts`. */
export async function staffAbsenceRulesOf(tx: TenantTransaction): Promise<StaffAbsenceRules> {
  const school = await schoolOf(tx);
  return school ? STAFF_ABSENCES.read(school) : DEFAULT_STAFF_ABSENCE_RULES;
}

/**
 * Colloqui generali (MEE-2): how many blocks with the same teacher a family may book for each
 * child on a general meeting afternoon. Read when an afternoon is published, which keeps it.
 */
export const MEETINGS: CriteriaGroup<MeetingSettings> = {
  action: 'school.meeting_settings',
  read: (s) => ({ meetingDayBlocksPerTeacher: s.meetingDayBlocksPerTeacher }),
  write: (i) => ({ meetingDayBlocksPerTeacher: i.meetingDayBlocksPerTeacher }),
};

/** The blocks per teacher of a new general meeting afternoon in the school of the transaction. */
export async function meetingDayBlocksOf(tx: TenantTransaction): Promise<number> {
  const school = await schoolOf(tx);
  return school ? school.meetingDayBlocksPerTeacher : DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER;
}

/**
 * Not using the recovery course (REC-2, O.M. 92/2007, art. 7): whether a student of age declares
 * on their own, and the days after the final scrutinio within which a declaration is accepted.
 */
export const RECOVERY_OPT_OUT: CriteriaGroup<RecoveryOptOutSettings> = {
  action: 'school.recovery_opt_out_settings',
  read: (s) => ({
    adultStudentDeclares: s.recoveryOptOutByAdultStudent,
    deadlineDays: s.recoveryOptOutDeadlineDays,
  }),
  write: (i) => ({
    recoveryOptOutByAdultStudent: i.adultStudentDeclares,
    recoveryOptOutDeadlineDays: i.deadlineDays,
  }),
};

/** The school's rules for declaring not to use a recovery course, for `checkRecoveryOptOut`. */
export async function recoveryOptOutPolicyOf(tx: TenantTransaction): Promise<RecoveryOptOutPolicy> {
  const school = await schoolOf(tx);
  return school ? RECOVERY_OPT_OUT.read(school) : { ...DEFAULT_RECOVERY_OPT_OUT_POLICY };
}

/**
 * Convocations of substitutes from the graduatorie d'istituto (PERS-9): aspirants convoked at
 * once, hours to answer, who is skipped, what the e-mail says about answering.
 */
export const HIRING: CriteriaGroup<HiringSettings> = {
  action: 'school.hiring_settings',
  read: (s) => ({
    convokeCount: s.hiringConvokeCount,
    responseHours: s.hiringResponseHours,
    excludeRefusals: s.hiringExcludeRefusals,
    offerToEmployed: s.hiringOfferToEmployed,
    contactNote: s.hiringContactNote,
  }),
  write: (i) => ({
    hiringConvokeCount: i.convokeCount,
    hiringResponseHours: i.responseHours,
    hiringExcludeRefusals: i.excludeRefusals,
    hiringOfferToEmployed: i.offerToEmployed,
    hiringContactNote: i.contactNote,
  }),
};

/** The way of convoking of the school of the transaction, for `nextCandidates`. */
export async function hiringRulesOf(tx: TenantTransaction): Promise<HiringRules> {
  const school = await schoolOf(tx);
  return school ? HIRING.read(school) : DEFAULT_HIRING_RULES;
}

/**
 * Certificates and declarations of the personnel (PERS-11): digital act or paper, who signs, the
 * models of declarations. Not yet chosen (null), or a value the register does not know: the
 * register's suggestion for that value. Each certificate keeps what it was issued with.
 */
export const STAFF_CERTIFICATES: CriteriaGroup<StaffCertificateSettings> = {
  action: 'school.staff_certificate_settings',
  read: (s) => {
    const policy = staffCertificatePolicy(s.staffCertificatePolicy);
    return { ...policy, templates: [...policy.templates] };
  },
  write: (i) => ({
    staffCertificatePolicy: { ...i, templates: i.templates.map((t) => ({ ...t })) },
  }),
  check: (i) => {
    const check = checkStaffCertificatePolicy(i);
    if (check.ok) return;
    const messages = {
      template_key_invalid: `La chiave «${check.detail}» non va bene: lettere minuscole, cifre e _.`,
      template_key_repeated: `Due modelli hanno la stessa chiave «${check.detail}».`,
      unknown_placeholder: `Il segnaposto {${check.detail}} non esiste: usa ${DECLARATION_PLACEHOLDERS.map((p) => `{${p}}`).join(', ')}.`,
      unknown_protocol_class: `La classe ${check.detail} non è nel titolario.`,
    } as const;
    throw badRequest(check.reason, messages[check.reason]);
  },
};

function staffCertificatePolicy(stored: Record<string, unknown> | null): StaffCertificatePolicy {
  const d = DEFAULT_STAFF_CERTIFICATE_POLICY;
  if (!stored) return { ...d, templates: d.templates.map((t) => ({ ...t })) };
  const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
    list.find((v) => v === value) ?? fallback;
  const templates = Array.isArray(stored.templates)
    ? stored.templates.flatMap((t: unknown) => {
        const r = t as Record<string, unknown> | null;
        return r &&
          typeof r.key === 'string' &&
          typeof r.title === 'string' &&
          typeof r.body === 'string'
          ? [{ key: r.key, title: r.title, body: r.body }]
          : [];
      })
    : d.templates.map((t) => ({ ...t }));
  return {
    defaultForm: oneOf(STAFF_CERTIFICATE_FORMS, stored.defaultForm, d.defaultForm),
    otherFormAllowed:
      typeof stored.otherFormAllowed === 'boolean' ? stored.otherFormAllowed : d.otherFormAllowed,
    signer: oneOf(STAFF_CERTIFICATE_SIGNERS, stored.signer, d.signer),
    digitalSignatureNote:
      typeof stored.digitalSignatureNote === 'string'
        ? stored.digitalSignatureNote
        : d.digitalSignatureNote,
    includeHours: typeof stored.includeHours === 'boolean' ? stored.includeHours : d.includeHours,
    classCode: typeof stored.classCode === 'string' ? stored.classCode : d.classCode,
    templates,
  };
}

/** The register's suggestion, shown next to the school's choices to go back to it. */
export const DEFAULT_STAFF_CERTIFICATES: StaffCertificateSettings = {
  ...DEFAULT_STAFF_CERTIFICATE_POLICY,
  templates: DEFAULT_STAFF_CERTIFICATE_POLICY.templates.map((t) => ({ ...t })),
};

/** The certificate policy of the school of the transaction. */
export async function staffCertificatePolicyOf(
  tx: TenantTransaction,
): Promise<StaffCertificatePolicy> {
  const school = await schoolOf(tx);
  return staffCertificatePolicy(school?.staffCertificatePolicy ?? null);
}

/**
 * The public organigram in Amministrazione trasparente (ORG-2): whether it is published, with the
 * leadership or not, which kinds of assignment and in which section. Writing replaces the choice.
 */
export const PUBLIC_ORGANIGRAM: CriteriaGroup<PublicOrganigramSettings> = {
  action: 'school.public_organigram_settings',
  read: (s) => ({
    published: s.publicOrganigram,
    leadership: s.publicOrganigramLeadership,
    kinds: [...s.publicOrganigramKinds],
    sectionSlug: s.publicOrganigramSection,
  }),
  write: (i) => ({
    publicOrganigram: i.published,
    publicOrganigramLeadership: i.leadership,
    publicOrganigramKinds: [...new Set(i.kinds)],
    publicOrganigramSection: i.sectionSlug,
  }),
};

/** What the school publishes of its organigram, for `publicOrganigram`. */
export async function publicOrganigramOf(tx: TenantTransaction): Promise<PublicOrganigramChoice> {
  const school = await schoolOf(tx);
  return school ? PUBLIC_ORGANIGRAM.read(school) : DEFAULT_PUBLIC_ORGANIGRAM;
}

async function schoolOf(tx: TenantTransaction): Promise<School | undefined> {
  const [school] = await tx.select().from(schools);
  return school;
}

/** The risk thresholds of the school of the transaction, for `dropoutRisk`. */
export async function riskThresholdsOf(tx: TenantTransaction): Promise<RiskThresholds> {
  const school = await schoolOf(tx);
  return school ? RISK.read(school) : DEFAULT_RISK_THRESHOLDS;
}

/** Who reads the dropout-risk signals in the school of the transaction (STAT-1). */
export async function dropoutAudienceOf(tx: TenantTransaction): Promise<DropoutRiskAudience> {
  const school = await schoolOf(tx);
  return school
    ? (school.riskDropoutAudience as DropoutRiskAudience)
    : DEFAULT_DROPOUT_RISK_AUDIENCE;
}

/** When a student is «at risk» of losing the year in the school of the transaction. */
export async function attendanceOptionsOf(tx: TenantTransaction): Promise<AttendanceOptions> {
  const school = await schoolOf(tx);
  return school
    ? { warningShare: Number(school.attendanceWarningShare) }
    : DEFAULT_ATTENDANCE_OPTIONS;
}

/** The yearly hours the classes of the school must reach, for `hoursProgress`. */
export async function hoursRequirementsOf(
  tx: TenantTransaction,
): Promise<readonly HoursRequirement[]> {
  const school = await schoolOf(tx);
  if (!school) return DEFAULT_HOURS_REQUIREMENTS;
  const minutes = {
    civic_education: school.civicEducationMinutes,
    orientation: school.orientationMinutes,
  } as const;
  return DEFAULT_HOURS_REQUIREMENTS.map((req) => {
    const value = minutes[req.tag as keyof typeof minutes];
    if (value === undefined) return req;
    const levels = Object.keys(req.minutesByLevel).map(Number);
    return { ...req, minutesByLevel: Object.fromEntries(levels.map((l) => [l, value])) };
  });
}

/**
 * When the families are reminded of a booked meeting (MEE-3): days before and local time. A
 * booking keeps the reminder it was given; a change applies to the bookings made after it.
 */
export const MEETING_REMINDER: CriteriaGroup<MeetingReminderSettings> = {
  action: 'school.meeting_reminder_settings',
  read: (s) => ({ daysBefore: s.meetingReminderDays, time: s.meetingReminderTime }),
  write: (i) => ({ meetingReminderDays: i.daysBefore, meetingReminderTime: i.time }),
};

/** The reminder rule of the school of the transaction, for `meetingReminderAt`. */
export async function meetingReminderOf(tx: TenantTransaction): Promise<MeetingReminderRule> {
  const school = await schoolOf(tx);
  return school ? MEETING_REMINDER.read(school) : DEFAULT_MEETING_REMINDER;
}

/**
 * Extra hours of the teachers (PERS-14): the kinds of support course whose meetings count, and a
 * signed substitution as one hour or its minutes. Stored in the order of the vocabulary; a kind
 * the register no longer knows is skipped, an unknown unit reads as one hour.
 */
export const EXTRA_HOURS: CriteriaGroup<ExtraHoursSettings> = {
  action: 'school.extra_hours_settings',
  read: (s) => ({
    supportKinds: SUPPORT_COURSE_KINDS.filter((k) => s.extraHoursSupportKinds.includes(k)),
    substitutionUnit: s.extraHoursSubstitutionUnit === 'minutes' ? 'minutes' : 'lesson',
  }),
  write: (i) => ({
    extraHoursSupportKinds: SUPPORT_COURSE_KINDS.filter((k) => i.supportKinds.includes(k)),
    extraHoursSubstitutionUnit: i.substitutionUnit,
  }),
};

/** The extra-hours rules of the school of the transaction, for `extraHoursByMonth`. */
export async function extraHoursRulesOf(tx: TenantTransaction): Promise<ExtraHoursRules> {
  const school = await schoolOf(tx);
  return school ? EXTRA_HOURS.read(school) : DEFAULT_EXTRA_HOURS_RULES;
}

/**
 * What a push says on the lock screen (NOT-3): the kind of news or only that there is news. Read
 * by the worker at every push, so a change applies to the next one.
 */
export const PUSH: CriteriaGroup<PushSettings> = {
  action: 'school.push_settings',
  read: (s) => ({
    detail: (PUSH_DETAILS as readonly string[]).includes(s.pushDetail)
      ? (s.pushDetail as PushDetail)
      : DEFAULT_PUSH_DETAIL,
  }),
  write: (i) => ({ pushDetail: i.detail }),
};

/** The push detail of the school of the transaction, for `pushNotice`. */
export async function pushDetailOf(tx: TenantTransaction): Promise<PushDetail> {
  const school = await schoolOf(tx);
  return school ? PUSH.read(school).detail : DEFAULT_PUSH_DETAIL;
}

/**
 * How the daily register of protocol goes to preservation (PROT-1): through the conservatore or
 * by hand, whether empty days are sent, within how many working days. Changed by the presidenza
 * or the DSGA, who answer for the protocol service.
 */
export const PRESERVATION: CriteriaGroup<PreservationSettings> = {
  action: 'school.preservation_settings',
  writers: [...new Set([...rolesWith('presidenza'), ...rolesWith('protocol.cancel')])],
  read: (s) => ({
    mode: s.preservationMode as PreservationMode,
    sendsEmptyDays: s.preservationSendsEmptyDays,
    deadlineWorkingDays: s.preservationDeadlineDays,
    workingSaturday: s.preservationWorkingSaturday,
  }),
  write: (i) => ({
    preservationMode: i.mode,
    preservationSendsEmptyDays: i.sendsEmptyDays,
    preservationDeadlineDays: i.deadlineWorkingDays,
    preservationWorkingSaturday: i.workingSaturday,
  }),
};

/** The preservation policy of the school of the transaction. */
export async function preservationPolicyOf(tx: TenantTransaction): Promise<PreservationPolicy> {
  const school = await schoolOf(tx);
  return school ? PRESERVATION.read(school) : DEFAULT_PRESERVATION_POLICY;
}

/**
 * The emergency protocol register (PROT-5, DPR 445/2000, art. 63): the prefix of its numbers,
 * the numbering by year or by register, who authorises it. Changed by the principal, who answers
 * for the protocol service; a register keeps the prefix and numbering it was opened with.
 */
export const EMERGENCY_PROTOCOL: CriteriaGroup<EmergencyProtocolSettings> = {
  action: 'school.emergency_protocol_settings',
  writers: ['principal'],
  read: (s) => {
    const openers = EMERGENCY_OPENER_ROLES.filter((r) =>
      (s.emergencyProtocolOpeners as readonly string[]).includes(r),
    );
    return {
      prefix: isEmergencyPrefix(s.emergencyProtocolPrefix)
        ? s.emergencyProtocolPrefix
        : DEFAULT_EMERGENCY_RULES.prefix,
      numbering: (EMERGENCY_NUMBERINGS as readonly string[]).includes(s.emergencyProtocolNumbering)
        ? (s.emergencyProtocolNumbering as EmergencyNumbering)
        : DEFAULT_EMERGENCY_RULES.numbering,
      openers: openers.length > 0 ? openers : [...DEFAULT_EMERGENCY_RULES.openers],
    };
  },
  write: (i) => ({
    emergencyProtocolPrefix: i.prefix,
    emergencyProtocolNumbering: i.numbering,
    emergencyProtocolOpeners: EMERGENCY_OPENER_ROLES.filter((r) => i.openers.includes(r)),
  }),
};

/** The emergency register rules of the school of the transaction. */
export async function emergencyRulesOf(tx: TenantTransaction): Promise<EmergencyRegisterRules> {
  const school = await schoolOf(tx);
  return school ? EMERGENCY_PROTOCOL.read(school) : DEFAULT_EMERGENCY_RULES;
}

/**
 * The codes of the segnatura di protocollo (PROT-7): codice IPA, AOO and register, as the school
 * has them on IndicePA. Set by who answers for the protocol service (the principal, the DSGA),
 * read by the staff. Written as the segnatura writes them; a code left empty is null.
 */
export const PROTOCOL_SEGNATURA: CriteriaGroup<ProtocolSegnaturaSettings> = {
  action: 'school.protocol_segnatura_settings',
  writers: ['principal', 'dsga'],
  read: (s) => ({
    ipaCode: s.protocolIpaCode,
    aooCode: s.protocolAooCode,
    registerCode: s.protocolRegisterCode,
  }),
  // The check has run: a code set is a valid one; only its case and spaces change here.
  write: (i) => ({
    protocolIpaCode: i.ipaCode?.trim().toLowerCase() ?? null,
    protocolAooCode: i.aooCode?.trim().toUpperCase() ?? null,
    protocolRegisterCode: i.registerCode?.trim().toUpperCase() ?? null,
  }),
  check: (i) => {
    // A code left empty is not checked: each set one must be a code.
    const check = checkSegnaturaCodes({
      ipaCode: i.ipaCode ?? 'unset',
      aooCode: i.aooCode ?? 'UNSET',
      registerCode: i.registerCode ?? 'UNSET',
    });
    if (check.ok) return;
    const messages = {
      invalid_ipa_code:
        'Il codice IPA ha da 2 a 40 lettere, cifre o trattini bassi, come su IndicePA (per esempio istsc_fiis01200x).',
      invalid_aoo_code:
        'Il codice dell’AOO ha solo lettere, cifre o trattini bassi, come su IndicePA.',
      invalid_register_code:
        'Il codice del registro ha solo lettere, cifre o trattini bassi, come su IndicePA.',
    } as const;
    throw unprocessable(check.reason, messages[check.reason]);
  },
};

/** The codes of the segnatura of the school of the transaction; null until all three are set. */
export async function segnaturaCodesOf(tx: TenantTransaction): Promise<SegnaturaCodes | null> {
  const school = await schoolOf(tx);
  if (!school) return null;
  const { ipaCode, aooCode, registerCode } = PROTOCOL_SEGNATURA.read(school);
  return ipaCode && aooCode && registerCode ? { ipaCode, aooCode, registerCode } : null;
}

/**
 * The kinds of plan whose approved version is notified to who signs it (PLAN-4). A kind the
 * register no longer knows is dropped; the order is the register's.
 */
export const PLAN_SIGN_NOTICE: CriteriaGroup<PlanSignNoticeSettings> = {
  action: 'school.plan_sign_notice_settings',
  read: (s) => ({ kinds: knownPlanKinds(s.planSignNoticeKinds) }),
  write: (i) => ({ planSignNoticeKinds: knownPlanKinds(i.kinds) }),
};

/** The school's choice of the transaction, for `planSignNotified`. */
export async function planSignNoticeOf(tx: TenantTransaction): Promise<PlanSignNoticePolicy> {
  const school = await schoolOf(tx);
  return school
    ? PLAN_SIGN_NOTICE.read(school)
    : { kinds: [...DEFAULT_PLAN_SIGN_NOTICE_POLICY.kinds] };
}

/** Text left empty is not set: null. */
const blankToNull = (value: string | null | undefined) => (value?.trim() ? value.trim() : null);

/** The creditor as the school stored it: every field, set or null. */
const creditorOfSchool = (s: School): CreditorSettings => ({
  creditorName: s.paymentCreditorName,
  creditorTaxCode: s.paymentCreditorTaxCode,
  cbillCode: s.paymentCbillCode,
  creditorInfo: s.paymentCreditorInfo,
});

/**
 * The school as creditor of its pagoPA notices (PAG-3): what the printed notice says. The DSGA
 * keeps the accounts and the dirigente is the legal representative: they set it.
 */
export const PAYMENTS: CriteriaGroup<PaymentSettings> = {
  action: 'school.payment_settings',
  writers: ['principal', 'dsga'],
  read: (s) => creditorOfSchool(s),
  write: (i) => {
    const taxCode = blankToNull(i.creditorTaxCode);
    const cbill = blankToNull(i.cbillCode);
    // A field left out (undefined) is skipped by the update: the school's choice stays.
    return {
      paymentCreditorName: blankToNull(i.creditorName),
      paymentCreditorTaxCode: taxCode
        ? (checkCreditorTaxCode(taxCode) as { taxCode: string }).taxCode
        : null,
      paymentCbillCode:
        i.cbillCode === undefined
          ? undefined
          : cbill
            ? (checkCbillCode(cbill) as { cbillCode: string }).cbillCode
            : null,
      paymentCreditorInfo: i.creditorInfo === undefined ? undefined : blankToNull(i.creditorInfo),
    };
  },
  check: (i) => {
    const taxCode = blankToNull(i.creditorTaxCode);
    if (taxCode && !checkCreditorTaxCode(taxCode).ok)
      throw badRequest(
        'creditor_tax_code_invalid',
        'Il codice fiscale della scuola ha 11 cifre: lo trovi sui documenti contabili dell’istituto.',
      );
    const cbill = blankToNull(i.cbillCode);
    if (cbill && !checkCbillCode(cbill).ok)
      throw badRequest('cbill_code_invalid', 'Il codice CBILL ha 5 lettere o cifre.');
  },
};

/** The school as creditor, for `creditorOf`: not set yet in a school that never chose. */
export async function creditorSettingsOf(tx: TenantTransaction): Promise<CreditorSettings> {
  const school = await schoolOf(tx);
  return school ? creditorOfSchool(school) : DEFAULT_CREDITOR_SETTINGS;
}

/**
 * Messe a disposizione (PERS-10): whether the public form takes them, how long they are kept,
 * what is asked, the office's order, the privacy notice and the declaration (null = the
 * register's suggestion; a text equal to it is stored as null, so it follows the register), the
 * titolario class and who the automatic protocol entries are registered for.
 */
export const MAD: CriteriaGroup<MadSettings> = {
  action: 'school.mad_settings',
  read: (s) => ({
    open: s.madOpen,
    retentionMonths: s.madRetentionMonths,
    confirmHours: s.madConfirmHours,
    responseHours: s.madResponseHours,
    curriculumRequired: s.madCurriculumRequired,
    phoneRequired: s.madPhoneRequired,
    birthDateRequired: s.madBirthDateRequired,
    order: (MAD_ORDERS as readonly string[]).includes(s.madOrder)
      ? (s.madOrder as MadOrder)
      : DEFAULT_MAD_POLICY.order,
    privacyNotice: s.madPrivacyNotice ?? DEFAULT_MAD_PRIVACY_NOTICE,
    declaration: s.madDeclaration ?? DEFAULT_MAD_DECLARATION,
    protocolClassCode: s.madProtocolClassCode,
    registrarId: s.madRegistrarId as MadSettings['registrarId'],
    limits: madLimitsOfSchool(s),
  }),
  write: (i) => ({
    madOpen: i.open,
    madRetentionMonths: i.retentionMonths,
    madConfirmHours: i.confirmHours,
    madResponseHours: i.responseHours,
    madCurriculumRequired: i.curriculumRequired,
    madPhoneRequired: i.phoneRequired,
    madBirthDateRequired: i.birthDateRequired,
    madOrder: i.order,
    madPrivacyNotice: i.privacyNotice === DEFAULT_MAD_PRIVACY_NOTICE ? null : i.privacyNotice,
    madDeclaration: i.declaration === DEFAULT_MAD_DECLARATION ? null : i.declaration,
    madProtocolClassCode: i.protocolClassCode,
    madRegistrarId: i.registrarId,
    // Left out, the caps stay as they are (clients written before SEC-12).
    ...(i.limits
      ? {
          madDailySubmissions: i.limits.dailySubmissions,
          madDailyUploadKb: i.limits.dailyUploadKb,
          madDailyProtocolEntries: i.limits.dailyProtocolEntries,
          madCurriculumMaxKb: i.limits.curriculumMaxKb,
        }
      : {}),
  }),
  check: (i) => {
    if (i.limits && !checkMadLimits(i.limits).ok)
      throw badRequest('limit_out_of_range', 'Un limite del modulo è fuori dai valori ammessi.');
    const check = checkMadPolicy(i);
    if (check.ok) return;
    throw badRequest(
      check.reason,
      check.reason === 'retention_out_of_range'
        ? 'La conservazione va da 1 a 120 mesi.'
        : 'Le ore vanno da 1 a 720.',
    );
  },
  verify: async (tx, i) => {
    const classes = await tx
      .select({ code: protocolClasses.code })
      .from(protocolClasses)
      .where(
        and(eq(protocolClasses.code, i.protocolClassCode), isNull(protocolClasses.cancelledAt)),
      )
      .limit(1);
    if (classes.length === 0 && !DEFAULT_TITOLARIO.some((k) => k.code === i.protocolClassCode))
      throw unprocessable(
        'protocol_class_missing',
        `Il titolario della scuola non ha la classe ${i.protocolClassCode}: scegli una classe che esiste.`,
      );
    if (!i.registrarId) return;
    if (!(await isCurrentProtocolRegistrar(tx, i.registrarId, todayInItaly())))
      throw unprocessable(
        'mad_registrar_not_staff',
        'Chi protocolla le messe a disposizione è una persona della scuola che tiene il protocollo.',
      );
  },
};

/**
 * Whether the person keeps the protocol of the school today: a membership with a role that
 * registers protocol entries, in force on `today` (open dates count as in force).
 */
export async function isCurrentProtocolRegistrar(
  tx: TenantTransaction,
  userId: string,
  today: string,
): Promise<boolean> {
  const [member] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        inArray(memberships.role, [...rolesWith('protocol.register')]),
        or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
      ),
    )
    .limit(1);
  return Boolean(member);
}

/** The school's choices about offers, for the public form and the office. */
export async function madPolicyOf(tx: TenantTransaction): Promise<MadPolicy> {
  const school = await schoolOf(tx);
  if (!school) return { ...DEFAULT_MAD_POLICY };
  const { limits: _limits, ...policy } = MAD.read(school);
  return policy;
}

function madLimitsOfSchool(s: School): MadLimits {
  return {
    dailySubmissions: s.madDailySubmissions,
    dailyUploadKb: s.madDailyUploadKb,
    dailyProtocolEntries: s.madDailyProtocolEntries,
    curriculumMaxKb: s.madCurriculumMaxKb,
  };
}

/** The daily caps of the public MAD form (SEC-12), as the school chose them. */
export async function madLimitsOf(tx: TenantTransaction): Promise<MadLimits> {
  const school = await schoolOf(tx);
  return school ? madLimitsOfSchool(school) : { ...DEFAULT_MAD_LIMITS };
}

/**
 * Accessibility (A11Y-16, Legge 4/2004): the school's statement, published on form.agid.gov.it,
 * and the address that receives the reports of barriers. Both empty until the presidenza sets
 * them; every page of the register links them.
 */
export const ACCESSIBILITY: CriteriaGroup<AccessibilitySettings> = {
  action: 'school.accessibility_settings',
  read: (s) => ({
    statementUrl: s.accessibilityStatementUrl,
    contactEmail: s.accessibilityContactEmail,
  }),
  write: (i) => {
    const url = blankToNull(i.statementUrl);
    const statement = url ? checkStatementUrl(url) : null;
    return {
      accessibilityStatementUrl: statement?.ok ? statement.url : null,
      accessibilityContactEmail: blankToNull(i.contactEmail),
    };
  },
  check: (i) => {
    const url = blankToNull(i.statementUrl);
    if (url && !checkStatementUrl(url).ok)
      throw badRequest(
        'statement_url_invalid',
        'La dichiarazione si pubblica su form.agid.gov.it: copia qui il suo indirizzo, con https://.',
      );
    const email = blankToNull(i.contactEmail);
    if (email && !isContactEmail(email))
      throw badRequest(
        'contact_email_invalid',
        'L’indirizzo per le segnalazioni non è un’email valida.',
      );
  },
};

export { schoolOf };
