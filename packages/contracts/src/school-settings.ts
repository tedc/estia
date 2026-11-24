import { z } from 'zod';
import { ASSESSMENT_KINDS, ASSESSMENT_PAPER_RELEASES } from './agenda';
import { PUBLIC_NOTICE_KINDS, TransparencySlugSchema } from './albo';
import { BODY_KINDS } from './bodies';
import { EXIT_WITHOUT_VISTO } from './class-events';
import { ClockSchema } from './common';
import { NOTE_ACKNOWLEDGEMENT_SCOPES } from './discipline';
import { RoleSchema } from './me';
import { PUSH_DETAILS } from './notifications';
import { STAFF_ASSIGNMENT_KINDS } from './organization';
import { ActChannelSchema } from './paper-or-register';
import { EMERGENCY_NUMBERINGS, EMERGENCY_OPENER_ROLES, PRESERVATION_MODES } from './protocol';
import { ANTICIPATION_SIGNATURES, JUSTIFICATION_MOTIVES, SIGNATURE_CHANNELS } from './register';
import { SUSPENSION_READINGS } from './scrutiny';
import { DELEGATE_ROLES, STAFF_REQUEST_KINDS } from './staff-requests';
import { ANNUAL_MINUTES_REASONS } from './student-annual-minutes';
import { ADULT_PLAN_SIGNERS, STUDENT_PLAN_KINDS } from './student-plans';
import { SUPPORT_COURSE_KINDS } from './support';
import { TEXTBOOK_LOAN_CRITERIA, TEXTBOOK_LOAN_MISSING_ISEE } from './textbooks';

/**
 * Criteria of the school about grades, set by the presidenza after the collegio docenti decides.
 * `passMark`: the average below which a subject is flagged during the year (cockpit, family,
 * class figures); the final scrutinio keeps the legal 6.
 */
export const GradeSettingsSchema = z.object({
  passMark: z.number().min(1).max(10).multipleOf(0.05),
});

export type GradeSettings = z.infer<typeof GradeSettingsSchema>;

/**
 * How the personnel may sign in: the roles for which the school turns the school's password off
 * (SPID or CIE only). Families never have a password.
 */
export const SignInSettingsSchema = z.object({
  passwordDisabledFor: z.array(RoleSchema).max(30),
});
export type SignInSettings = z.infer<typeof SignInSettingsSchema>;

/**
 * The roles that need a second factor after the password (SEC-4): the code of an authenticator
 * app, or a recovery code. The presidenza and the offices until the school chooses otherwise;
 * only roles with a password count (SPID and CIE already have two factors). `defaultFor` is
 * what the register suggests, read only.
 */
export const SecondFactorSettingsSchema = z.object({
  requiredFor: z.array(RoleSchema).max(30),
  defaultFor: z.array(RoleSchema).optional(),
});
export type SecondFactorSettings = z.infer<typeof SecondFactorSettingsSchema>;

/** Scrutinio criteria of the collegio docenti (CAL-3). */
export const ScrutinySettingsSchema = z.object({
  /** Decimals from which a proposal rounds the average up: 0.5 is the usual rounding. */
  gradeProposalThreshold: z.number().min(0).max(1).multipleOf(0.05),
  /** Most insufficient subjects for a suspended judgement instead of a non-admission. */
  maxDebtSubjects: z.number().int().min(0).max(14),
  /**
   * Recalculating the proposals of an open scrutinio (SCR-1): `true` keeps the proposals a
   * teacher changed by hand, `false` replaces them with the computed ones. Always in the answer;
   * a client that does not send it keeps the school's choice.
   */
  recomputeKeepsEdited: z.boolean().optional(),
});

/** Rules of the school's regulations on bodies and trips (CAL-5). */
export const OrganisationSettingsSchema = z.object({
  /** Days of notice for convening a collegial body. */
  convocationNoticeDays: z.number().int().min(0).max(60),
  /** Students per accompanying teacher on a trip. */
  studentsPerCompanion: z.number().int().min(1).max(50),
  /**
   * Participants with a disability (PEI) per extra companion on a trip; `null` = none added
   * automatically. Optional when writing: left out, it stays as it is (older clients).
   */
  tripDisabilityCompanionRatio: z.number().int().min(1).max(50).nullable().optional(),
});

/**
 * The notice of the regulations by kind of body (CONF-9): a kind left out uses the school's
 * notice (`convocationNoticeDays` of the organisation settings).
 */
export const ConvocationSettingsSchema = z.object({
  noticeDaysByKind: z.partialRecord(z.enum(BODY_KINDS), z.number().int().min(0).max(60)),
});
export type ConvocationSettings = z.infer<typeof ConvocationSettingsSchema>;

/** Who reads the dropout-risk signals, as in `packages/domain/src/statistics.ts`. */
export const DROPOUT_RISK_AUDIENCES = [
  'class_teachers',
  'coordinator',
  'presidenza',
  'off',
] as const;

/** Thresholds of the dropout-risk signals of the statistics (CAL-4). */
export const RiskSettingsSchema = z.object({
  /** Share of the monte ore missed (0.15 = 15%). */
  absenceShare: z.number().gt(0).max(1).multipleOf(0.01),
  /** Fall of the average between the first and the last grades. */
  gradeDrop: z.number().gt(0).max(9).multipleOf(0.1),
  disciplinaryNotes: z.number().int().min(1).max(50),
  insufficientSubjects: z.number().int().min(1).max(14),
  /**
   * Share of the allowed absences (a quarter of the monte ore, DPR 122/2009 art. 14 c. 7) from
   * which a student is «vicino al limite» for the teacher, the family and the statistics
   * (0.8 = 80%). Always in the answer; a client that does not send it keeps the current one.
   */
  attendanceWarningShare: z.number().gt(0).max(1).multipleOf(0.01).optional(),
  /**
   * Who reads the dropout-risk signals (STAT-1, GDPR art. 35): `class_teachers` (the teachers of
   * the class and the administration, at the start), `coordinator` (the coordinator and the
   * presidenza), `presidenza`, `off` (not computed). Always in the answer; a client that does not
   * send it keeps the current one. Values may be added: clients tolerate unknown ones.
   */
  dropoutAudience: z.enum(DROPOUT_RISK_AUDIENCES).optional(),
});

/** Hours a year of Educazione civica and orientation each class must reach (REG-11). */
export const HoursSettingsSchema = z.object({
  civicEducationHours: z.number().int().min(0).max(200),
  orientationHours: z.number().int().min(0).max(200),
});

export type ScrutinySettings = z.infer<typeof ScrutinySettingsSchema>;
export type OrganisationSettings = z.infer<typeof OrganisationSettingsSchema>;
export type RiskSettings = z.infer<typeof RiskSettingsSchema>;
export type HoursSettings = z.infer<typeof HoursSettingsSchema>;

/** What «+» and «-» add to or take from a grade (CAL-6): new grades only, old ones keep theirs. */
export const GradeScaleSettingsSchema = z.object({
  plusValue: z.number().min(0).max(0.5).multipleOf(0.05),
  minusValue: z.number().min(0).max(0.5).multipleOf(0.05),
});
export type GradeScaleSettings = z.infer<typeof GradeScaleSettingsSchema>;

/** The school's regulations on collegial bodies (DEL-3): quorum and ties. */
export const DeliberationSettingsSchema = z.object({
  /** Bodies that meet validly only with every member present («collegio perfetto»). */
  allMembersFor: z.array(z.enum(BODY_KINDS)).max(20),
  tieRule: z.enum(['chair_prevails', 'rejected']),
  /**
   * In a secret vote (DEL-1), whether blank ballots count among the votes cast (`counted`: a
   * motion needs more votes for than against and blank together) or are left aside like
   * abstentions (`not_counted`, the default). Left out on a change, it stays as it is.
   */
  blankBallotsRule: z.enum(['not_counted', 'counted']).optional(),
  /**
   * Bodies whose register of deliberations every member of the staff reads (CONF-8); the others
   * only their members and the administration. Left out on a change, it stays as it is. Never
   * `glo`: its acts carry the health data of one student (D.I. 182/2020, GDPR art. 9).
   */
  publicRegisterFor: z
    .array(
      z
        .enum(BODY_KINDS)
        .refine((k): boolean => k !== 'glo', 'Il registro del GLO lo leggono solo i componenti.'),
    )
    .max(20)
    .optional(),
});

/** Limits of the CCNL applied by the personnel desk (PERS-3). */
export const StaffLeaveSettingsSchema = z.object({
  holidayDaysPerYear: z.number().int().min(0).max(60),
  personalDaysPerYear: z.number().int().min(0).max(30),
  law104DaysPerMonth: z.number().int().min(0).max(10),
  shortPermitMaxMinutes: z.number().int().min(1).max(480),
  shortPermitMinutesPerYear: z.number().int().min(0).max(10_000),
  /** Days in advance a holiday or a short permit is asked. */
  noticeDays: z.number().int().min(0).max(60),
  /**
   * Where the requests are submitted (HYB-9): in the `register` by who asks, on the `paper` form
   * handed in at the office (which records it), or `both`, the starting value. Left out by an
   * older client: the school's choice stays.
   */
  submissionChannel: ActChannelSchema.optional(),
  /** Where they are decided: in the register, on the paper form recorded by the office, or both. */
  decisionChannel: ActChannelSchema.optional(),
});

/**
 * Spending caps of the required books by year of course (DM 43/2012 and following), in cents,
 * `null` for none; and how far above it the teachers' board may go with a motivated deliberation.
 */
export const TextbookCapsSettingsSchema = z.object({
  capsCents: z.array(z.number().int().min(1).max(200_000).nullable()).length(5),
  tolerancePercent: z.number().int().min(0).max(100),
  /**
   * How much lower the cap is when every required book of a class is mixed or digital (10%),
   * and when every one is digital only (30%), as DM 781/2013. Left out, they stay as they are.
   */
  mixedReductionPercent: z.number().int().min(0).max(100).optional(),
  digitalReductionPercent: z.number().int().min(0).max(100).optional(),
});

/**
 * How the school lends its books (comodato d'uso, TXT-3), as its bodies deliberated: the
 * ranking criteria of the requests, first to last (each once; none = order of arrival); the ISEE
 * in cents above which a request is not admitted (`null` = none); with a threshold, whether a
 * request without ISEE is left out (`exclude`) or ranked last (`last`); the day, `MM-DD`, by which
 * a book on loan goes back.
 */
export const TextbookLoanSettingsSchema = z.object({
  criteria: z
    .array(z.enum(TEXTBOOK_LOAN_CRITERIA))
    .max(TEXTBOOK_LOAN_CRITERIA.length)
    .refine((c) => new Set(c).size === c.length, 'each criterion once'),
  iseeMaxCents: z.number().int().min(1).max(100_000_000).nullable(),
  missingIsee: z.enum(TEXTBOOK_LOAN_MISSING_ISEE),
  returnBy: z.string().regex(/^\d{2}-\d{2}$/, 'expected MM-DD'),
});
export type TextbookLoanSettings = z.infer<typeof TextbookLoanSettingsSchema>;

/** From what share of its students on a trip a class counts as away (TRIP-3), in percent. */
export const TripSettingsSchema = z.object({
  classAwayPercent: z.number().int().min(1).max(100),
  /**
   * Where the accompanying teachers take on the duty of supervision (HYB-2): `register` (a tap),
   * `paper` (the signed sheet, recorded by the office) or `both`, the starting value. Optional
   * when writing: left out, it stays as it is (older clients).
   */
  companionCommitment: ActChannelSchema.optional(),
  /** The presidenza approves a trip only once the companions needed have committed (HYB-2). */
  approvalNeedsCommitment: z.boolean().optional(),
});

// Kept in sync with packages/domain/src/bookings.ts (a test in apps/api checks it).
export const BOOKING_APPROVERS = ['office', 'presidenza'] as const;

/** The school's rules for bookings of rooms and resources (RES-1). */
export const BookingSettingsSchema = z.object({
  /** The longest booking, in minutes. */
  maxMinutes: z.number().int().min(15).max(1440),
  /** The most weeks a weekly booking may span. */
  maxRepeatWeeks: z.number().int().min(1).max(60),
  /** A lesson of the timetable held in the resource makes it not bookable in that hour. */
  timetableBlocks: z.boolean(),
  /** Without a bell time for the lesson's hour, the lesson takes the whole day of the resource. */
  unknownBellBlocksDay: z.boolean(),
  /** Who approves the bookings of the resources that need it: the office or the presidenza. */
  approvers: z.enum(BOOKING_APPROVERS),
});

/**
 * Where the forms (also the authorisations of the trips) are answered (HYB-2): in the `register`
 * by the families, on the `paper` slip recorded by the office, or `both`, the starting value.
 */
export const ConsentChannelSettingsSchema = z.object({ answer: ActChannelSchema });
export type ConsentChannelSettings = z.infer<typeof ConsentChannelSettingsSchema>;

export type TripSettings = z.infer<typeof TripSettingsSchema>;
export type BookingSettings = z.infer<typeof BookingSettingsSchema>;
export type TextbookCapsSettings = z.infer<typeof TextbookCapsSettingsSchema>;

/**
 * The book list of students and families (TXT-2): whether they see the recommended books too, and
 * whether a student or the family may keep the activation codes of the books in the register.
 */
export const TextbookListSettingsSchema = z.object({
  familiesSeeRecommended: z.boolean(),
  activationCodes: z.boolean(),
});
export type TextbookListSettings = z.infer<typeof TextbookListSettingsSchema>;
export type DeliberationSettings = z.infer<typeof DeliberationSettingsSchema>;
export type StaffLeaveSettings = z.infer<typeof StaffLeaveSettingsSchema>;

// Kept in sync with packages/domain/src/staff-absences.ts (a test in apps/api checks it).
export const STAFF_EMPLOYMENT_GROUPS = ['permanent', 'fixed_term', 'short_term'] as const;

/** The illness of one group of contracts: the post kept in a window, paid band after band. */
const IllnessRuleSchema = z.object({
  /** The window before each day: 36 months, the triennio. */
  windowMonths: z.number().int().min(1).max(120),
  /** Days the post is kept (comporto): 540 = 18 months of 30 days. */
  protectedDays: z.number().int().min(0).max(3650),
  /** Paid slices in order, each a number of days at a percent of the salary. */
  payBands: z
    .array(
      z.object({
        days: z.number().int().min(1).max(3650),
        percent: z.number().int().min(1).max(100),
      }),
    )
    .max(6),
});

const KindsSchema = z
  .array(z.enum(STAFF_REQUEST_KINDS))
  .max(STAFF_REQUEST_KINDS.length)
  .refine((k) => new Set(k).size === k.length, 'each kind once');

/**
 * How the absences of the personnel count by kind of contract, and the decree (PERS-12): comporto
 * and pay of the illness for each group of contracts, the first days of an illness withheld, the
 * kinds not paid, those reducing ferie and seniority, and the «VISTO…» lines of the decree.
 * The register's reading of the CCNL is the default; the school changes it.
 */
export const StaffAbsenceSettingsSchema = z.object({
  illness: z.object({
    permanent: IllnessRuleSchema,
    fixed_term: IllnessRuleSchema,
    short_term: IllnessRuleSchema,
  }),
  illnessFirstDaysWithheld: z.number().int().min(0).max(60),
  withheldKinds: KindsSchema,
  holidayReducingKinds: KindsSchema,
  seniorityReducingKinds: KindsSchema,
  unpaidIllnessReduces: z.boolean(),
  /** Whether the decree is issued with the approval; otherwise the office issues it. */
  decreeOnApproval: z.boolean(),
  decreePreamble: z.array(z.string().trim().min(3).max(300)).max(12),
});
export type StaffAbsenceSettings = z.infer<typeof StaffAbsenceSettingsSchema>;

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const COVER_CRITERIA = [
  'support_for_support',
  'same_campus',
  'no_extra_cost',
  'support_stays_in_class',
  'teaches_class',
  'same_section',
  'availability_type',
  'freed',
  'owes_hours',
  'at_school',
  'fewest_substitutions',
] as const;

/**
 * How the cover dashboard ranks who can take an hour: the criteria the school uses, first to
 * last. A criterion left out does not count; the register suggests an order, the school decides.
 */
export const CoverSettingsSchema = z.object({
  criteria: z
    .array(z.enum(COVER_CRITERIA))
    .max(COVER_CRITERIA.length)
    .refine((c) => new Set(c).size === c.length, 'each criterion once'),
});
export type CoverSettings = z.infer<typeof CoverSettingsSchema>;

// Kept in sync with packages/domain/src/staff-requests.ts (a test in apps/api checks it).
export const ATA_ROLES = [
  'secretary',
  'admin_assistant_students',
  'admin_assistant_staff',
  'technical_assistant',
  'school_assistant',
] as const;

/**
 * Who decides the requests of the personnel desk (CONF-1): for the ATA personnel the DSGA or the
 * principal (CCNL 2006-09, art. 13, c. 11); for the teachers the principal or the vicario on the
 * principal's delegation (D.Lgs. 165/2001, art. 25, c. 5); the ATA roles that pass through the
 * DSGA. A request keeps the decider it had when it was submitted.
 */
export const StaffDeciderSettingsSchema = z.object({
  ata: z.enum(['dsga', 'principal']),
  teachers: z.enum(['principal', 'deputy']),
  dsgaRoles: z
    .array(z.enum(ATA_ROLES))
    .max(ATA_ROLES.length)
    .refine((r) => new Set(r).size === r.length, 'each role once'),
  /**
   * Whether the principal is notified too of a request delegated to the vicario (PERS-1). Left out
   * by an older client: it stays as it is.
   */
  principalToldOfDelegated: z.boolean().optional(),
});
export type StaffDeciderSettings = z.infer<typeof StaffDeciderSettingsSchema>;

/**
 * The principal's dated delegations (PERS-5): which roles may receive one (the vicario by
 * default, the collaborators if the school chooses) and whether the act must carry its protocol
 * number. Changed by the principal only.
 */
export const DelegationSettingsSchema = z.object({
  delegateRoles: z
    .array(z.enum(DELEGATE_ROLES))
    .min(1)
    .max(DELEGATE_ROLES.length)
    .refine((r) => new Set(r).size === r.length, 'each role once'),
  protocolRequired: z.boolean(),
});
export type DelegationSettings = z.infer<typeof DelegationSettingsSchema>;

/**
 * How the absences in the lessons of a subject count (REG-9): from how many minutes a lesson missed
 * in part (late entry, early exit) counts as a whole lesson (null: the minutes count as they are),
 * whether the minutes below that still count, and whether the pagella shows the hours of absence
 * per subject.
 */
export const SubjectAbsenceSettingsSchema = z.object({
  wholeLessonFromMinutes: z.number().int().min(1).max(120).nullable(),
  shortCounts: z.boolean(),
  reportCardShowsSubjects: z.boolean(),
});
export type SubjectAbsenceSettings = z.infer<typeof SubjectAbsenceSettingsSchema>;

/**
 * A student's own monte ore (TT-2): the reasons the school admits (all four by default; which
 * reduce it by law is to be verified) and whether the act that decided it must be named.
 */
export const PersonalMinutesSettingsSchema = z.object({
  reasons: z
    .array(z.enum(ANNUAL_MINUTES_REASONS))
    .max(ANNUAL_MINUTES_REASONS.length)
    .refine((r) => new Set(r).size === r.length, 'each reason once'),
  referenceRequired: z.boolean(),
});
export type PersonalMinutesSettings = z.infer<typeof PersonalMinutesSettingsSchema>;
// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const SCHOOL_PUBLISH_RULES = ['admin', 'staff'] as const;
export const CAMPUS_PUBLISH_RULES = ['admin', 'site_head', 'staff'] as const;
export const CLASS_PUBLISH_RULES = ['admin', 'coordinator', 'class_teachers'] as const;
export const PEOPLE_PUBLISH_RULES = ['admin', 'staff'] as const;

/**
 * Who may publish communications to each scope, besides the administration (which always may):
 * `site_head` the head of that plesso, `coordinator` the coordinator of the class,
 * `class_teachers` every teacher of the class, `staff` any member of the staff.
 */
export const CommunicationSettingsSchema = z.object({
  school: z.enum(SCHOOL_PUBLISH_RULES),
  campus: z.enum(CAMPUS_PUBLISH_RULES),
  class: z.enum(CLASS_PUBLISH_RULES),
  people: z.enum(PEOPLE_PUBLISH_RULES),
  /**
   * Where the presa visione of a circular is taken (HYB-3): `register`, `paper` (the office
   * records the signed sheet) or `both`, the starting value. Always in a response; left out by an
   * older client, it stays as it is.
   */
  circularAcknowledgement: ActChannelSchema.optional(),
  /** Where the adhesion asked by a circular (a strike) is declared (HYB-3); as above. */
  circularAdhesion: ActChannelSchema.optional(),
});
export type CommunicationSettings = z.infer<typeof CommunicationSettingsSchema>;

const PublicationDays = z.number().int().min(1).max(366);

/**
 * Days an act stays on the albo by kind, when the publisher does not say otherwise: the
 * regulation of the school's albo. Every kind has its value (the register starts from 15).
 */
export const AlboSettingsSchema = z.object({
  daysByKind: z.record(z.enum(PUBLIC_NOTICE_KINDS), PublicationDays),
});
export type AlboSettings = z.infer<typeof AlboSettingsSchema>;
// Kept in sync with packages/domain/src/outcomes.ts (a test in apps/api checks it).
export const MINUTES_PLACEHOLDERS = [
  'className',
  'schoolYear',
  'periodName',
  'date',
  'students',
] as const;

const MinutesLabelSchema = z.string().trim().min(1).max(120);

/**
 * The words of the draft minutes for each outcome of the law, for a student still to decide
 * (`undecided`) and before the list of debts (`debts`).
 */
export const MinutesLabelsSchema = z.object({
  admitted: MinutesLabelSchema,
  not_admitted: MinutesLabelSchema,
  suspended_judgement: MinutesLabelSchema,
  year_not_valid: MinutesLabelSchema,
  undecided: MinutesLabelSchema,
  debts: MinutesLabelSchema,
});

/**
 * The school's model of the minutes of a scrutinio (CONF-10): a text with placeholders
 * (`MINUTES_PLACEHOLDERS`, `{students}` required) and the words of the outcomes.
 */
export const ScrutinyMinutesSettingsSchema = z.object({
  template: z.string().trim().min(1).max(10_000),
  labels: MinutesLabelsSchema,
});
export type ScrutinyMinutesSettings = z.infer<typeof ScrutinyMinutesSettingsSchema>;

/** As read: the school's model and the register's suggested one, to go back to it. */
export const ScrutinyMinutesSettingsViewSchema = ScrutinyMinutesSettingsSchema.extend({
  defaults: ScrutinyMinutesSettingsSchema,
});
export type ScrutinyMinutesSettingsView = z.infer<typeof ScrutinyMinutesSettingsViewSchema>;
/**
 * Which kinds of assessment count in the daily and weekly limits (REG-6): the school may count,
 * for instance, only written and practical tests. The limits themselves are set with the
 * deliberation (`POST /school/assessment-limits`); every kind counts until the school chooses.
 */
export const AssessmentSettingsSchema = z.object({
  countedKinds: z
    .array(z.enum(ASSESSMENT_KINDS))
    .min(1)
    .max(ASSESSMENT_KINDS.length)
    .refine((k) => new Set(k).size === k.length, 'each kind once'),
});
export type AssessmentSettings = z.infer<typeof AssessmentSettingsSchema>;

/**
 * The paper of an assessment attached in the agenda (PRV-1): from when its teacher may show it
 * to the class (`day_after` until the school chooses, `assessment_day`, `never`), and whether
 * the other teachers of the class read it before. Students and families never see it before.
 */
export const AssessmentPaperSettingsSchema = z.object({
  release: z.enum(ASSESSMENT_PAPER_RELEASES),
  classTeachersRead: z.boolean(),
});
export type AssessmentPaperSettings = z.infer<typeof AssessmentPaperSettingsSchema>;

/**
 * What else the cover dashboard offers for an hour besides a substitute (SUB-6), as the school
 * decides: anticipations, late entries, early exits of the class; and whether the families and
 * the students of the class are told through the register as soon as the presidenza confirms
 * (and when a change is taken back, SUB-8); how who anticipates signs the hour (SUB-8:
 * `own_subject`, the starting value, or `substitute`). Always in the answer; left out of a
 * request, it stays as it is (clients written before SUB-8).
 */
export const CoverOptionsSettingsSchema = z.object({
  anticipations: z.boolean(),
  lateEntries: z.boolean(),
  earlyExits: z.boolean(),
  notifyFamilies: z.boolean(),
  anticipationSignature: z.enum(ANTICIPATION_SIGNATURES).optional(),
});
export type CoverOptionsSettings = z.infer<typeof CoverOptionsSettingsSchema>;

/**
 * Who leaves when the class leaves early (SUB-10): whether a minor needs a guardian's visto of
 * the notice (true at the start), where the visto is taken (register, diary or both, the start),
 * and whether the exit of a minor without it is refused (the start) or recorded with a warning.
 * A late entry changes nothing.
 */
export const ClassExitClearanceSettingsSchema = z.object({
  requireVisto: z.boolean(),
  vistoChannel: ActChannelSchema,
  withoutVisto: z.enum(EXIT_WITHOUT_VISTO),
});
export type ClassExitClearanceSettings = z.infer<typeof ClassExitClearanceSettingsSchema>;

/**
 * The school's choices on external tools (PRV-2): minutes an access lasts before the teacher
 * connects the tool again, and whether the points of a grade proposal are kept (for the teacher
 * and the presidenza only: never for students and families).
 */
export const ClientAccessSettingsSchema = z.object({
  tokenMinutes: z.number().int().min(15).max(1440),
  keepPoints: z.boolean(),
});
export type ClientAccessSettings = z.infer<typeof ClientAccessSettingsSchema>;

/**
 * The register of the class (REG-3): for how many days after a lesson who signed it may still
 * correct its topic (0 = only on the day of the lesson). Every correction keeps the previous text.
 * `justificationChannel` (HYB-4): where absences are justified, `register` (the family from its
 * account), `paper` (booklet or printed form, recorded by a teacher or the office) or `both`, the
 * starting value. Always in the answer; left out of a request, it stays as it is.
 */
// Kept in sync with packages/domain/src/permissions.ts (apps/api/src/common/vocabulary.test.ts).
/** The offices a school may allow to annul the register acts of others (SEC-7). */
export const REGISTER_OVERRIDE_ROLES = ['secretary', 'dsga', 'admin_assistant_students'] as const;

export const RegisterSettingsSchema = z.object({
  topicCorrectionDays: z.number().int().min(0).max(30),
  justificationChannel: ActChannelSchema.optional(),
  /**
   * Who annuls the grades, notes, absences, assessments and lessons recorded by others, besides
   * the presidenza (SEC-7): none at the start. Always in the answer; left out of a request, it
   * stays as it is.
   */
  annulOthersRoles: z
    .array(z.enum(REGISTER_OVERRIDE_ROLES))
    .max(REGISTER_OVERRIDE_ROLES.length)
    .refine((r) => new Set(r).size === r.length, 'each role once')
    .optional(),
});
export type RegisterSettings = z.infer<typeof RegisterSettingsSchema>;

/**
 * Colloqui generali (MEE-2): how many blocks with the same teacher a family may book for each
 * child on a general meeting afternoon. One until the school chooses; each afternoon keeps the
 * number it was published with.
 */
export const MeetingSettingsSchema = z.object({
  meetingDayBlocksPerTeacher: z.number().int().min(1).max(10),
});
export type MeetingSettings = z.infer<typeof MeetingSettingsSchema>;

/**
 * The reminder of a booked parent-teacher meeting (MEE-3), as the school decides: how many days
 * before the meeting (0 = the same day, null = no reminder) and at what local time. The family gets
 * it on the channels where they hear about meetings at once.
 */
export const MeetingReminderSettingsSchema = z.object({
  daysBefore: z.number().int().min(0).max(14).nullable(),
  time: ClockSchema,
});
export type MeetingReminderSettings = z.infer<typeof MeetingReminderSettingsSchema>;

/**
 * What a push notification says on the lock screen (NOT-3), as the school decides: the kind of
 * news («Un nuovo voto sul registro», the default) or only that there is news. Never the act.
 */
export const PushSettingsSchema = z.object({
  detail: z.enum(PUSH_DETAILS),
});
export type PushSettings = z.infer<typeof PushSettingsSchema>;

/**
 * The scale of the judgements of Catholic religion and the alternative activity (SCR-2), from
 * the lowest voice: a criterion of the collegio docenti. At least two voices, none repeated.
 */
export const ReligionJudgementSettingsSchema = z.object({
  scale: z.array(z.string().trim().min(1).max(40)).min(2).max(12),
});
export type ReligionJudgementSettings = z.infer<typeof ReligionJudgementSettingsSchema>;

/** As read: the school's scale and the register's suggested one, to go back to it. */
export const ReligionJudgementSettingsViewSchema = ReligionJudgementSettingsSchema.extend({
  defaults: ReligionJudgementSettingsSchema,
});
export type ReligionJudgementSettingsView = z.infer<typeof ReligionJudgementSettingsViewSchema>;

/**
 * The tabellone published to the families (SCR-3): how a suspended judgement reads before the
 * September completion (`shown` = «sospensione del giudizio», `pending` = «esito in attesa»)
 * and for how many days it stays visible after the publication (`null` = no limit).
 */
export const TabelloneSettingsSchema = z.object({
  suspension: z.enum(SUSPENSION_READINGS),
  visibleDays: z.number().int().min(1).max(366).nullable(),
});
export type TabelloneSettings = z.infer<typeof TabelloneSettingsSchema>;

/**
 * Supplenze between paper and register (SUB-7): where the substitute takes notice of a
 * substitution and where the hour is signed, as the school decides: `register` only, `paper`
 * only (the sheet at the front desk, marked in the register by the office), or `both`, the
 * starting value (either one counts).
 */
export const SubstitutionSignatureSettingsSchema = z.object({
  acknowledgement: z.enum(SIGNATURE_CHANNELS),
  lessonSignature: z.enum(SIGNATURE_CHANNELS),
});
export type SubstitutionSignatureSettings = z.infer<typeof SubstitutionSignatureSettingsSchema>;

/**
 * The declaration of not using a recovery course (REC-2, O.M. 92/2007, art. 7): whether a student
 * of age declares on their own, and the days after the final scrutinio closed within which it is
 * accepted (`null`: no deadline). Until the school chooses: yes, and no deadline.
 */
export const RecoveryOptOutSettingsSchema = z.object({
  adultStudentDeclares: z.boolean(),
  deadlineDays: z.number().int().min(1).max(120).nullable(),
});
export type RecoveryOptOutSettings = z.infer<typeof RecoveryOptOutSettingsSchema>;

/**
 * Convocations of substitutes from the graduatorie d'istituto (PERS-9): how many aspirants are
 * convoked at once, the hours they have to answer, whether who refused a post of a ranking this
 * year is skipped, whether who already has a post of the school on those days is convoked too,
 * and what the e-mail says about how to answer (empty: nothing beyond the post and the deadline).
 */
export const HiringSettingsSchema = z.object({
  convokeCount: z.number().int().min(1).max(20),
  responseHours: z.number().int().min(1).max(168),
  excludeRefusals: z.boolean(),
  offerToEmployed: z.boolean(),
  contactNote: z.string().trim().max(500),
});
export type HiringSettings = z.infer<typeof HiringSettingsSchema>;

// Kept in sync with packages/domain/src/extra-hours.ts (a test in apps/api checks it).
export const EXTRA_HOURS_SUBSTITUTION_UNITS = ['lesson', 'minutes'] as const;

/**
 * What the register adds up as extra hours of the teachers (PERS-14): the kinds of support
 * course whose meetings count, and whether a signed substitution counts one hour (`lesson`) or
 * the minutes of the lesson (`minutes`). Recovery courses and help desks, one hour each, until
 * the school chooses.
 */
export const ExtraHoursSettingsSchema = z.object({
  supportKinds: z
    .array(z.enum(SUPPORT_COURSE_KINDS))
    .max(SUPPORT_COURSE_KINDS.length)
    .refine((k) => new Set(k).size === k.length, 'each kind once'),
  substitutionUnit: z.enum(EXTRA_HOURS_SUBSTITUTION_UNITS),
});
export type ExtraHoursSettings = z.infer<typeof ExtraHoursSettingsSchema>;

/**
 * The public organigram in Amministrazione trasparente (ORG-2), as the presidenza decides:
 * whether it is published, with the leadership or not, which kinds of assignment, in which
 * section (by default «Organizzazione › Articolazione degli uffici», D.Lgs. 33/2013, art. 13).
 */
export const PublicOrganigramSettingsSchema = z.object({
  published: z.boolean(),
  leadership: z.boolean(),
  kinds: z.array(z.enum(STAFF_ASSIGNMENT_KINDS)).max(20),
  sectionSlug: TransparencySlugSchema,
});
export type PublicOrganigramSettings = z.infer<typeof PublicOrganigramSettingsSchema>;

/**
 * How the school sends the daily register of protocol to preservation (PROT-1): through the
 * conservatore linked to the registro or by hand on its portal, whether empty days are sent too,
 * and within how many working days after the day (Saturday counted if the office works then).
 */
export const PreservationSettingsSchema = z.object({
  mode: z.enum(PRESERVATION_MODES),
  sendsEmptyDays: z.boolean(),
  deadlineWorkingDays: z.number().int().min(1).max(10),
  /** Whether the office works on Saturday (it counts for the deadline); no, until it chooses. */
  workingSaturday: z.boolean(),
});
export type PreservationSettings = z.infer<typeof PreservationSettingsSchema>;

/**
 * The emergency protocol register (PROT-5, DPR 445/2000, art. 63), as the school decides: the
 * prefix of its numbers (a capital letter, then up to five letters or digits), whether the
 * numbering runs through the year or starts again in each register, and who authorises it.
 * Each register keeps the prefix and numbering it was opened with.
 */
export const EmergencyProtocolSettingsSchema = z.object({
  prefix: z
    .string()
    .trim()
    .regex(/^[A-Z][A-Z0-9]{0,5}$/, 'expected a capital letter, then up to five letters or digits'),
  numbering: z.enum(EMERGENCY_NUMBERINGS),
  openers: z
    .array(z.enum(EMERGENCY_OPENER_ROLES))
    .min(1)
    .max(EMERGENCY_OPENER_ROLES.length)
    .refine((r) => new Set(r).size === r.length, 'a role is repeated'),
});
export type EmergencyProtocolSettings = z.infer<typeof EmergencyProtocolSettingsSchema>;

const SegnaturaCode = z.string().trim().min(1).max(40).nullable();

/**
 * The codes of the segnatura di protocollo (PROT-7), as the school has them on IndicePA: codice
 * IPA of the school, code of its AOO and of the protocol register. Letters, digits and
 * underscore (422 `invalid_ipa_code`, `invalid_aoo_code`, `invalid_register_code`); `null` =
 * not set, and until all three are set the entries carry no segnatura. A change applies to the
 * entries registered after it: each entry keeps the codes it was registered with. Changed by who
 * answers for the protocol service (the principal, the DSGA).
 */
export const ProtocolSegnaturaSettingsSchema = z.object({
  ipaCode: SegnaturaCode,
  aooCode: SegnaturaCode,
  registerCode: SegnaturaCode,
});
export type ProtocolSegnaturaSettings = z.infer<typeof ProtocolSegnaturaSettingsSchema>;

/**
 * Who is told of an approved version of a plan to sign (PLAN-4): the kinds of plan (PEI, PDP,
 * PFI) whose approval notifies the guardians who may act, and the student for their own PFI.
 * All three at first; a kind left out is signed without a notice (on paper at the meeting).
 */
export const PlanSignNoticeSettingsSchema = z.object({
  kinds: z
    .array(z.enum(STUDENT_PLAN_KINDS))
    .max(STUDENT_PLAN_KINDS.length)
    .refine((k) => new Set(k).size === k.length, 'each kind once'),
});
export type PlanSignNoticeSettings = z.infer<typeof PlanSignNoticeSettingsSchema>;

/**
 * Who signs the PEI, PDP and PFI of a student of age (PLAN-5): the student alone (`student`), or
 * the student and the guardians who still see their record (`student_and_guardians`, the starting
 * value). The student of age always signs their own plans.
 */
export const PlanSignatureSettingsSchema = z.object({
  adultSigners: z.enum(ADULT_PLAN_SIGNERS),
});
export type PlanSignatureSettings = z.infer<typeof PlanSignatureSettingsSchema>;

/**
 * What the school decides about its student-athletes: the sporting levels it accepts (from the
 * yearly note of the Ministry), whether the sporting motive of a justification is only for
 * recognised student-athletes, and for which motives the derogation is proposed on acceptance.
 */
export const StudentAthleteSettingsSchema = z.object({
  sportLevels: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  sportMotiveRequiresAthlete: z.boolean(),
  derogationMotives: z
    .array(z.enum(JUSTIFICATION_MOTIVES))
    .max(JUSTIFICATION_MOTIVES.length)
    .refine((m) => new Set(m).size === m.length, 'each motive once'),
});
export type StudentAthleteSettings = z.infer<typeof StudentAthleteSettingsSchema>;

/** The school's choices with the register's starting list of levels, to go back to it. */
export const StudentAthleteSettingsViewSchema = StudentAthleteSettingsSchema.extend({
  defaults: z.object({ sportLevels: z.array(z.string()) }),
});
export type StudentAthleteSettingsView = z.infer<typeof StudentAthleteSettingsViewSchema>;

/**
 * The school as creditor of its pagoPA notices (PAG-3): the name printed (null = the school's
 * name), the codice fiscale of the school (11 digits, needed to print a notice), the CBILL code
 * (5 characters) and the contacts of the payments office. Set by the DSGA or the dirigente.
 */
export const PaymentSettingsSchema = z.object({
  creditorName: z.string().trim().min(3).max(140).nullable(),
  creditorTaxCode: z.string().trim().max(20).nullable(),
  /** Left out when writing: the stored code stays as it is. */
  cbillCode: z.string().trim().max(10).nullable().optional(),
  /** Left out when writing: the stored contacts stay as they are. */
  creditorInfo: z.string().trim().max(200).nullable().optional(),
});
export type PaymentSettings = z.infer<typeof PaymentSettingsSchema>;

/**
 * Refunds of paid notices (PAG-6), as the school's regulation of the contributions says: whether
 * only part of the amount may be given back, and whether the reference of the bank transfer
 * (CRO/TRN) is required when the refund is recorded.
 */
export const RefundSettingsSchema = z.object({
  partialAllowed: z.boolean(),
  transferReferenceRequired: z.boolean(),
});
export type RefundSettings = z.infer<typeof RefundSettingsSchema>;

/**
 * Disciplinary measures and notes between paper and register (HYB-8), as the school decides for
 * each step: `register`, `paper` or `both` (the starting value, either one counts). The notice of
 * a measure (in the register, or the letter with the receipt signed); the appeal to the organo di
 * garanzia (in the register, or on paper and by PEC recorded by the office); the «visto» of a note
 * (in the register, or signed on the diary), for the notes `noteAcknowledgementScope` says.
 */
export const DisciplinePaperSettingsSchema = z.object({
  measureNotice: ActChannelSchema,
  appeal: ActChannelSchema,
  noteAcknowledgement: ActChannelSchema,
  noteAcknowledgementScope: z.enum(NOTE_ACKNOWLEDGEMENT_SCOPES),
});
export type DisciplinePaperSettings = z.infer<typeof DisciplinePaperSettingsSchema>;
