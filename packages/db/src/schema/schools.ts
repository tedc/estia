import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import {
  adultGuardianAccessEnum,
  annualMinutesBasisEnum,
  assessmentKindEnum,
  assessmentPaperReleaseEnum,
  bodyKindEnum,
  roleEnum,
  staffAssignmentKindEnum,
  studentPlanKindEnum,
} from './enums';

/** The tenant. Every tenant-scoped table references it and is protected by RLS on `school_id`. */
export const schools = pgTable(
  'schools',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    // Codice meccanografico (MIUR), e.g. FIRH01000A.
    ministryCode: text('ministry_code').notNull().unique(),
    // What "+" and "-" add to or take from a grade: decided by the collegio docenti.
    gradePlusValue: numeric('grade_plus_value', { precision: 3, scale: 2 })
      .notNull()
      .default('0.25'),
    gradeMinusValue: numeric('grade_minus_value', { precision: 3, scale: 2 })
      .notNull()
      .default('0.25'),
    // Assessments (verifiche) a class may have: per day, and per week when set (null = no limit).
    maxAssessmentsPerDay: smallint('max_assessments_per_day').notNull().default(2),
    maxAssessmentsPerWeek: smallint('max_assessments_per_week'),
    // The kinds of assessment that count in those limits (REG-6): every kind until the school
    // chooses, e.g. only written and practical tests.
    countedAssessmentKinds: assessmentKindEnum('counted_assessment_kinds')
      .array()
      .notNull()
      .default(sql`'{written,oral,practical,graphic}'`),
    // The paper of an assessment (PRV-1): from when its teacher may show it to the class, and
    // whether the other teachers of the class read it before (students and families never do).
    assessmentPaperRelease: assessmentPaperReleaseEnum('assessment_paper_release')
      .notNull()
      .default('day_after'),
    assessmentPaperClassTeachersRead: boolean('assessment_paper_class_teachers_read')
      .notNull()
      .default(false),
    // Days after a lesson in which who signed it may still correct its topic (REG-3): 0 = only
    // on the day of the lesson. Every correction keeps the previous text (lesson_topic_revisions).
    topicCorrectionDays: smallint('topic_correction_days').notNull().default(0),
    // Where absences are justified (HYB-4): 'register' (the family from its account), 'paper' (the
    // booklet or the printed form, recorded by a teacher or the office) or 'both' (ActChannel).
    justificationChannel: text('justification_channel').notNull().default('both'),
    // Scrutinio proposals: decimals from which the average rounds up (0.5 = usual rounding).
    gradeProposalThreshold: numeric('grade_proposal_threshold', { precision: 3, scale: 2 })
      .notNull()
      .default('0.5'),
    // ISO weekdays with lessons (1 = Monday): Monday–Saturday unless the school has a short week.
    lessonWeekdays: smallint('lesson_weekdays').array().notNull().default(sql`'{1,2,3,4,5,6}'`),
    // Monte ore from weekly hours × 33 or from the lesson days of the calendar (when set).
    annualMinutesBasis: annualMinutesBasisEnum('annual_minutes_basis')
      .notNull()
      .default('calendar'),
    // Roles that may not sign in with the school's password here (SPID or CIE only): the school
    // only takes methods away from the defaults of the domain, never adds one (CAD, art. 64).
    passwordDisabledRoles: roleEnum('password_disabled_roles').array().notNull().default(sql`'{}'`),
    // Roles that need a second factor after the password here (SEC-4): the presidenza and the
    // offices by default (DEFAULT_SECOND_FACTOR_ROLES of the domain); SPID and CIE need nothing.
    secondFactorRoles: roleEnum('second_factor_roles')
      .array()
      .notNull()
      .default(
        sql`'{principal,vice_principal,ds_collaborator,dsga,secretary,admin_assistant_students,admin_assistant_staff}'`,
      ),
    // Dropout risk signals of the statistics (packages/domain/src/statistics.ts): share of the
    // monte ore missed, fall of the average, disciplinary notes, insufficient subjects.
    riskAbsenceShare: numeric('risk_absence_share', { precision: 3, scale: 2 })
      .notNull()
      .default('0.15'),
    riskGradeDrop: numeric('risk_grade_drop', { precision: 3, scale: 1 }).notNull().default('1'),
    riskDisciplinaryNotes: smallint('risk_disciplinary_notes').notNull().default(3),
    riskInsufficientSubjects: smallint('risk_insufficient_subjects').notNull().default(3),
    // Who reads the dropout-risk signals (STAT-1, GDPR art. 35): class_teachers, coordinator,
    // presidenza or off (packages/domain/src/statistics.ts, DROPOUT_RISK_AUDIENCES).
    riskDropoutAudience: text('risk_dropout_audience').notNull().default('class_teachers'),
    // Share of the allowed absences from which a student is «at risk» of losing the year
    // (packages/domain/src/attendance.ts); the three quarters of attendance are of the law.
    attendanceWarningShare: numeric('attendance_warning_share', { precision: 3, scale: 2 })
      .notNull()
      .default('0.80'),
    // Absences in the lessons of a subject (REG-9, `SubjectAbsenceOptions` of the domain): from
    // how many minutes a lesson missed in part counts whole (null: the minutes count as they
    // are), whether the minutes below it still count, and whether the pagella shows the hours of
    // absence per subject (yes, as in the report cards in use).
    subjectAbsenceWholeFromMinutes: smallint('subject_absence_whole_from_minutes'),
    subjectAbsenceShortCounts: boolean('subject_absence_short_counts').notNull().default(true),
    reportCardSubjectAbsences: boolean('report_card_subject_absences').notNull().default(true),
    // Hours a year of Educazione civica (L. 92/2019: 33) and orientation (DM 328/2022: 30).
    civicEducationMinutes: smallint('civic_education_minutes').notNull().default(1980),
    orientationMinutes: smallint('orientation_minutes').notNull().default(1800),
    // Regulations of the collegial bodies: kinds that need every member present («collegio
    // perfetto»), and what a tie does. Default: half plus one, the chair prevails.
    quorumAllKinds: bodyKindEnum('quorum_all_kinds').array().notNull().default(sql`'{}'`),
    tieRule: text('tie_rule').notNull().default('chair_prevails'),
    // In a secret vote, whether blank ballots count among the votes cast (DEL-1). Default: not.
    blankBallotsRule: text('blank_ballots_rule').notNull().default('not_counted'),
    /** Bodies whose register of deliberations the whole staff reads (CONF-8). */
    publicRegisterBodyKinds: bodyKindEnum('public_register_body_kinds')
      .array()
      .notNull()
      .default(sql`'{teachers_board,school_council,executive_board}'`),
    // Limits of the CCNL for the personnel desk (packages/domain/src/staff-requests.ts).
    staffHolidayDays: smallint('staff_holiday_days').notNull().default(32),
    staffPersonalDays: smallint('staff_personal_days').notNull().default(3),
    staffLaw104DaysPerMonth: smallint('staff_law104_days_per_month').notNull().default(3),
    staffShortPermitMaxMinutes: smallint('staff_short_permit_max_minutes').notNull().default(120),
    staffShortPermitMinutesPerYear: smallint('staff_short_permit_minutes_per_year')
      .notNull()
      .default(1080),
    staffNoticeDays: smallint('staff_notice_days').notNull().default(0),
    // How the absences of the personnel count by kind of contract, and the decree (PERS-12):
    // `StaffAbsenceRules` of packages/domain/src/staff-absences.ts. Null = the register's default;
    // a key left out takes the default too.
    staffAbsenceRules: jsonb('staff_absence_rules').$type<Record<string, unknown>>(),
    // Spending caps of the required books, by year of course (1–5), in cents: 0 = no cap
    // (DM 43/2012 and following; the school copies the figures of its kind of school).
    textbookCapsCents: integer('textbook_caps_cents')
      .array()
      .notNull()
      .default(sql`'{0,0,0,0,0}'::integer[]`),
    // How far above the cap a list may go with a motivated deliberation (10% by default).
    textbookCapTolerancePercent: smallint('textbook_cap_tolerance_percent').notNull().default(10),
    // How much lower the cap is when every required book of a class is mixed or digital, and
    // when every one is digital only (DM 781/2013: 10% and 30%; the school's to check).
    textbookMixedReductionPercent: smallint('textbook_mixed_reduction_percent')
      .notNull()
      .default(10),
    textbookDigitalReductionPercent: smallint('textbook_digital_reduction_percent')
      .notNull()
      .default(30),
    // The book list of students and families (TXT-2): whether they see the recommended books
    // too, and whether they may keep the activation codes of the books in the register.
    textbookFamiliesSeeRecommended: boolean('textbook_families_see_recommended')
      .notNull()
      .default(true),
    textbookActivationCodes: boolean('textbook_activation_codes').notNull().default(true),
    // How the school lends its books (TXT-3): the ranking criteria of the requests, first to last
    // (TEXTBOOK_LOAN_CRITERIA of the domain; the default is only a suggestion), the ISEE in cents
    // above which a request is not admitted (null = none), the day `MM-DD` books go back by.
    textbookLoanCriteria: text('textbook_loan_criteria')
      .array()
      .notNull()
      .default(sql`'{isee,submitted_at}'`),
    textbookLoanIseeMaxCents: integer('textbook_loan_isee_max_cents'),
    // With a threshold, a request without ISEE: 'exclude' (out of the ranking) or 'last'.
    textbookLoanMissingIsee: text('textbook_loan_missing_isee').notNull().default('exclude'),
    textbookLoanReturnBy: text('textbook_loan_return_by').notNull().default('06-30'),
    // The adopted books on the public page of the school (TXT-4): the lists by class, with the
    // prices and the recommended books; the separator of the CSV of the adoptions (`semicolon`,
    // `comma`, `tab`). packages/domain/src/textbooks.ts › DEFAULT_TEXTBOOK_PUBLICATION.
    textbookPublicLists: boolean('textbook_public_lists').notNull().default(true),
    textbookPublicPrices: boolean('textbook_public_prices').notNull().default(true),
    textbookPublicRecommended: boolean('textbook_public_recommended').notNull().default(true),
    textbookExportSeparator: text('textbook_export_separator').notNull().default('semicolon'),
    // The average below which a subject is flagged during the year (cockpit, family, class
    // figures): the school's criterion, 6 by default. The scrutinio keeps the legal 6.
    passMark: numeric('pass_mark', { precision: 4, scale: 2 }).notNull().default('6'),
    // Most insufficient subjects for which the final scrutinio proposes a suspended judgement
    // rather than a non-admission: a criterion of the collegio docenti.
    maxDebtSubjects: smallint('max_debt_subjects').notNull().default(3),
    // Recalculating the proposals of an open scrutinio (SCR-1): a proposal a teacher changed by
    // hand stays as it is (true) or is replaced by the computed one (false).
    scrutinyRecomputeKeepsEdited: boolean('scrutiny_recompute_keeps_edited')
      .notNull()
      .default(true),
    // The school's model of the minutes of a scrutinio, with placeholders, and the words of the
    // outcomes (MinutesLabels, by key); null = the register's suggestion
    // (packages/domain/src/outcomes.ts › DEFAULT_MINUTES_TEMPLATE, DEFAULT_MINUTES_LABELS).
    scrutinyMinutesTemplate: text('scrutiny_minutes_template'),
    scrutinyMinutesLabels: jsonb('scrutiny_minutes_labels').$type<Record<string, string>>(),
    // The scale of the judgements of religion and of the alternative activity, from the lowest
    // voice (SCR-2, a criterion of the collegio docenti); null = the register's suggestion
    // (packages/domain/src/scrutiny.ts › DEFAULT_RELIGION_JUDGEMENT_SCALE).
    religionJudgementScale: text('religion_judgement_scale').array(),
    // Student-athletes (PLAN-8): the sporting levels the school accepts, from the yearly note of
    // the Ministry (null = packages/domain/src/student-athletes.ts › DEFAULT_SPORT_LEVELS);
    // whether the sporting motive of a justification is only for recognised student-athletes;
    // the motives for which the derogation is proposed when a justification is accepted.
    sportLevels: text('sport_levels').array(),
    sportMotiveRequiresAthlete: boolean('sport_motive_requires_athlete').notNull().default(true),
    derogationMotives: text('derogation_motives')
      .array()
      .notNull()
      .default(sql`'{sport_competition}'`),
    // The tabellone published to the families (SCR-3): how a suspended judgement reads before
    // September (`shown` = «sospensione del giudizio», `pending` = «esito in attesa») and for how
    // many days it stays visible (null = no limit). packages/domain/src/published-outcomes.ts.
    tabelloneSuspension: text('tabellone_suspension').notNull().default('shown'),
    tabelloneVisibleDays: smallint('tabellone_visible_days'),
    // Certificates and declarations of the personnel (PERS-11): form, signer, models, as the
    // school chose them (StaffCertificatePolicy); null = the register's suggestion
    // (packages/domain/src/staff-certificates.ts › DEFAULT_STAFF_CERTIFICATE_POLICY).
    staffCertificatePolicy: jsonb('staff_certificate_policy').$type<Record<string, unknown>>(),
    // The emergency protocol register (PROT-5, DPR 445/2000, art. 63): the prefix of its numbers,
    // whether they run through the year (`year`) or start again in each register (`register`),
    // and who authorises it. packages/domain/src/protocol.ts › DEFAULT_EMERGENCY_RULES.
    emergencyProtocolPrefix: text('emergency_protocol_prefix').notNull().default('E'),
    emergencyProtocolNumbering: text('emergency_protocol_numbering').notNull().default('year'),
    emergencyProtocolOpeners: roleEnum('emergency_protocol_openers')
      .array()
      .notNull()
      .default(sql`'{principal}'`),
    // Refunds of paid notices (PAG-6), as the regulation of the contributions says: whether only
    // part of the amount may be given back, and whether the reference of the bank transfer is
    // required. packages/domain/src/payments.ts › DEFAULT_REFUND_POLICY.
    refundPartialAllowed: boolean('refund_partial_allowed').notNull().default(true),
    refundReferenceRequired: boolean('refund_reference_required').notNull().default(false),
    // What the guardians of a student of age still see, and whether they may justify.
    adultGuardianAccess: adultGuardianAccessEnum('adult_guardian_access').notNull().default('full'),
    adultGuardiansCanJustify: boolean('adult_guardians_can_justify').notNull().default(false),
    // Whether the student of age chooses, area by area, what their guardians still see
    // (adult_student_consents); their choice then replaces adult_guardian_access for them.
    adultStudentsChoose: boolean('adult_students_choose').notNull().default(true),
    // Students per accompanying teacher on a field trip (C.M. 291/1992, to be verified).
    studentsPerCompanion: smallint('students_per_companion').notNull().default(15),
    // Participants with a disability (PEI) per extra companion on a trip; null = none added
    // automatically (C.M. 291/1992 art. 8.2 asks for a qualified companion, not a ratio).
    tripDisabilityCompanionRatio: smallint('trip_disability_companion_ratio').default(1),
    // From what share of its students on a trip a class counts as away (its hours not taught):
    // 100 = all of them; below that, who stays at school keeps the lesson (TRIP-3, to be verified).
    tripClassAwayPercent: smallint('trip_class_away_percent').notNull().default(100),
    // Bookings of rooms and resources (RES-1): the longest booking, the most weeks of a weekly one,
    // whether a lesson of the timetable in the resource blocks it, whether a lesson without a bell
    // time takes the whole day, and who approves the resources that need it (office | presidenza).
    bookingMaxMinutes: smallint('booking_max_minutes').notNull().default(480),
    bookingMaxRepeatWeeks: smallint('booking_max_repeat_weeks').notNull().default(40),
    bookingTimetableBlocks: boolean('booking_timetable_blocks').notNull().default(true),
    bookingUnknownBellBlocksDay: boolean('booking_unknown_bell_blocks_day').notNull().default(true),
    bookingApprovers: text('booking_approvers').notNull().default('office'),
    // How the cover dashboard ranks candidates: the school's criteria, first to last (COVER_CRITERIA
    // of the domain; one left out does not count). The default is only the suggested order.
    coverCriteria: text('cover_criteria')
      .array()
      .notNull()
      .default(
        sql`'{support_for_support,same_campus,no_extra_cost,support_stays_in_class,teaches_class,same_section,availability_type,freed,owes_hours,at_school,fewest_substitutions}'`,
      ),
    // How the minutes the register knows become the whole hours of a proposed report (COMP-4):
    // down, nearest or up (REPORT_HOUR_ROUNDINGS of the domain). Down: never an hour not done.
    reportHourRounding: text('report_hour_rounding').notNull().default('down'),
    // Who decides the requests of the personnel desk (CONF-1): for the ATA the DSGA or the
    // principal (CCNL 2006-09, art. 13, c. 11), for the teachers the principal or the vicario by
    // delegation (`deputy`, D.Lgs. 165/2001, art. 25, c. 5), and which ATA roles pass through the
    // DSGA. The defaults are the register's behaviour before the choice existed.
    staffAtaDecider: text('staff_ata_decider').notNull().default('dsga'),
    staffTeacherDecider: text('staff_teacher_decider').notNull().default('principal'),
    staffDsgaRoles: roleEnum('staff_dsga_roles')
      .array()
      .notNull()
      .default(
        sql`'{secretary,admin_assistant_students,admin_assistant_staff,technical_assistant,school_assistant}'`,
      ),
    // The principal's dated delegations (PERS-5, `DelegationPolicy` of the domain): which roles
    // may receive one (the vicario by default; collaborators if the school chooses) and whether
    // the act must carry its protocol number.
    delegateRoles: roleEnum('delegate_roles').array().notNull().default(sql`'{vice_principal}'`),
    delegationProtocolRequired: boolean('delegation_protocol_required').notNull().default(false),
    // Whether the principal is told too of a request delegated to the vicario (PERS-1); by
    // default only the vicario, who decides it.
    staffPrincipalToldOfDelegated: boolean('staff_principal_told_of_delegated')
      .notNull()
      .default(false),
    // A student's own monte ore (TT-2, `PersonalMinutesPolicy` of the domain): the reasons the
    // school admits (all by default; which reduce it by law is to be verified) and whether the
    // act that decided it must be named.
    personalMinutesReasons: text('personal_minutes_reasons')
      .array()
      .notNull()
      .default(sql`'{reduced_timetable,religion_opt_out,exemption,other}'`),
    personalMinutesReferenceRequired: boolean('personal_minutes_reference_required')
      .notNull()
      .default(true),
    // Who may publish communications to each scope besides the administration (PublishPolicy of
    // the domain, CONF-4). The defaults are the rule before 8/11: school and plesso from the
    // administration, a class from its teachers, named people from any member of the staff.
    publishSchoolRule: text('publish_school_rule').notNull().default('admin'),
    publishCampusRule: text('publish_campus_rule').notNull().default('admin'),
    publishClassRule: text('publish_class_rule').notNull().default('class_teachers'),
    publishPeopleRule: text('publish_people_rule').notNull().default('staff'),
    // Days an act stays on the albo by kind (regulation of the school's albo), e.g.
    // {"call": 30}: a kind not set takes DEFAULT_PUBLICATION_DAYS of the domain (15).
    alboPublicationDays: jsonb('albo_publication_days')
      .$type<Record<string, number>>()
      .notNull()
      .default({}),
    // What else the cover dashboard offers besides a substitute (SUB-6): anticipations, late
    // entries and early exits of the class; and whether the families are told through the register.
    coverAnticipations: boolean('cover_anticipations').notNull().default(true),
    coverLateEntries: boolean('cover_late_entries').notNull().default(true),
    coverEarlyExits: boolean('cover_early_exits').notNull().default(true),
    coverNotifyFamilies: boolean('cover_notify_families').notNull().default(true),
    // Supplenze between paper and register (SUB-7): where the substitute takes notice and where
    // the hour is signed: 'register', 'paper' or 'both' (SignatureChannel of the domain).
    substitutionAcknowledgement: text('substitution_acknowledgement').notNull().default('both'),
    substitutionLessonSignature: text('substitution_lesson_signature').notNull().default('both'),
    // Forms and trips between paper and register (HYB-2): where the forms are answered, where
    // the companions take on the duty of supervision ('register', 'paper' or 'both', ActChannel
    // of the domain), and whether a trip is approved only once the companions needed committed.
    consentAnswerChannel: text('consent_answer_channel').notNull().default('both'),
    tripCompanionCommitment: text('trip_companion_commitment').notNull().default('both'),
    tripApprovalNeedsCommitment: boolean('trip_approval_needs_commitment').notNull().default(true),
    // Circulars between paper and register (HYB-3): where the presa visione of a circular is
    // taken and where its adhesion is declared: 'register', 'paper' or 'both' (ActChannel).
    circularAcknowledgement: text('circular_acknowledgement').notNull().default('both'),
    circularAdhesion: text('circular_adhesion').notNull().default('both'),
    // Three acts of the family between paper and register (HYB-5): the pickup delegation, the
    // request of a standing permission, the request of an early exit: 'register', 'paper' or
    // 'both' (ActChannel of the domain); and who decides the early exit (EARLY_EXIT_DECIDERS).
    pickupDelegationChannel: text('pickup_delegation_channel').notNull().default('both'),
    standingPermissionChannel: text('standing_permission_channel').notNull().default('both'),
    earlyExitChannel: text('early_exit_channel').notNull().default('both'),
    earlyExitDeciders: text('early_exit_deciders').notNull().default('class_teachers'),
    // Collegial bodies and scrutini between paper and register (HYB-7): where the attendance of a
    // meeting is taken, where the minutes and the tabellone are signed ('register', 'paper',
    // 'both'), and whether every teacher of the council signs the tabellone.
    bodyAttendanceChannel: text('body_attendance_channel').notNull().default('both'),
    bodyMinutesChannel: text('body_minutes_channel').notNull().default('both'),
    scrutinyBoardChannel: text('scrutiny_board_channel').notNull().default('both'),
    scrutinyBoardTeachersSign: boolean('scrutiny_board_teachers_sign').notNull().default(true),
    // Disciplinary measures and notes between paper and register (HYB-8): where the family takes
    // notice of a measure, where an appeal is presented, where the «visto» of a note is given:
    // 'register', 'paper' or 'both' (ActChannel of the domain); which notes ask the «visto»:
    // 'none', 'disciplinary' or 'all' (NOTE_ACKNOWLEDGEMENT_SCOPES of the domain).
    disciplineMeasureNotice: text('discipline_measure_notice').notNull().default('both'),
    disciplineAppeal: text('discipline_appeal').notNull().default('both'),
    noteAcknowledgement: text('note_acknowledgement').notNull().default('both'),
    noteAcknowledgementScope: text('note_acknowledgement_scope').notNull().default('disciplinary'),
    // Requests of the personnel between paper and register (HYB-9): where they are submitted and
    // where they are decided: 'register', 'paper' or 'both' (ActChannel of the domain).
    staffRequestSubmission: text('staff_request_submission').notNull().default('both'),
    staffRequestDecision: text('staff_request_decision').notNull().default('both'),
    // Meetings and report cards between paper and register (HYB-10): where a meeting is booked
    // (the family in the register, the staff for a request on the diary or by phone, or both) and
    // where the pagella is received (seen in the register, handed and signed on paper, or both).
    meetingBookingChannel: text('meeting_booking_channel').notNull().default('both'),
    reportCardReceiptChannel: text('report_card_receipt_channel').notNull().default('both'),
    // The class register on paper (HYB-11): where the teacher signs the hour ('register', as
    // before; 'paper', the day's sheet the office records; 'both') and who saves the roll call at
    // the assembly point ('register': the teacher; 'paper': the office from the ticked sheet).
    lessonSignatureChannel: text('lesson_signature_channel').notNull().default('register'),
    evacuationRollCallChannel: text('evacuation_roll_call_channel').notNull().default('both'),
    // How who anticipates signs the hour they do now (SUB-8): 'own_subject' (their own subject,
    // in their own role) or 'substitute' (as the substitute); ANTICIPATION_SIGNATURES of the domain.
    coverAnticipationSignature: text('cover_anticipation_signature')
      .notNull()
      .default('own_subject'),
    // Who leaves when the class leaves early (SUB-10): whether a minor needs a guardian's visto of
    // the notice, where the visto is taken ('register', 'paper' or 'both', ActChannel of the
    // domain), and whether the exit of a minor without it is refused or only warned of
    // ('refuse', 'warn': EXIT_WITHOUT_VISTO of the domain).
    classExitVistoRequired: boolean('class_exit_visto_required').notNull().default(true),
    classExitVistoChannel: text('class_exit_visto_channel').notNull().default('both'),
    classExitWithoutVisto: text('class_exit_without_visto').notNull().default('refuse'),
    // Presenze del personale (PERS-13, StaffAttendancePolicy of the domain): the paper sign-in
    // sheet, the clock-ins of a reader or both; the tolerance on a shortfall, the minimum and the
    // blocks of overtime, and which kinds of school closure are a day off for the personnel.
    staffClockRecording: text('staff_clock_recording').notNull().default('both'),
    staffToleranceMinutes: smallint('staff_tolerance_minutes').notNull().default(0),
    staffOvertimeMinimumMinutes: smallint('staff_overtime_minimum_minutes').notNull().default(0),
    staffOvertimeBlockMinutes: smallint('staff_overtime_block_minutes').notNull().default(1),
    staffOffClosureKinds: text('staff_off_closure_kinds')
      .array()
      .notNull()
      .default(sql`'{local_holiday}'`),
    // Whether the office of the personnel may record clock-ins, close the month and credit the
    // hour bank for themselves (SEC-14): no by default, someone else records them.
    staffSelfRecording: boolean('staff_self_recording').notNull().default(false),
    // Who annuls the register acts of others (grades, notes, absences) besides the presidenza
    // (SEC-7): nobody else by default; the school may add offices of the secretariat.
    registerOverrideRoles: roleEnum('register_override_roles').array().notNull().default(sql`'{}'`),
    // Who signs the plans of a student of age (PLAN-5): the student alone, or with the guardians.
    adultPlanSigners: text('adult_plan_signers').notNull().default('student_and_guardians'),
    // Messe a disposizione (PERS-10): whether the public form takes them (closed until the school
    // opens it), months they are kept after confirmation, hours to confirm the e-mail and to answer
    // a convocation, what is asked, the office's order ('received' or 'family_name'), the privacy
    // notice and the declaration (null = the register's suggested text), the titolario class and
    // who the automatic protocol entries are registered for (null = the principal in office).
    madOpen: boolean('mad_open').notNull().default(false),
    madRetentionMonths: smallint('mad_retention_months').notNull().default(12),
    madConfirmHours: smallint('mad_confirm_hours').notNull().default(48),
    madResponseHours: smallint('mad_response_hours').notNull().default(24),
    madCurriculumRequired: boolean('mad_curriculum_required').notNull().default(true),
    madPhoneRequired: boolean('mad_phone_required').notNull().default(false),
    madBirthDateRequired: boolean('mad_birth_date_required').notNull().default(true),
    madOrder: text('mad_order').notNull().default('received'),
    madPrivacyNotice: text('mad_privacy_notice'),
    madDeclaration: text('mad_declaration'),
    madProtocolClassCode: text('mad_protocol_class_code').notNull().default('VII.1'),
    madRegistrarId: text('mad_registrar_id'),
    // Daily caps of the public MAD form (SEC-12), Italian day: offers submitted, kilobytes of
    // curricula uploaded, automatic protocol entries; the size of one curriculum in kilobytes
    // (never above ATTACHMENT_MAX_BYTES). Beyond a cap the form refuses and the office is told.
    madDailySubmissions: integer('mad_daily_submissions').notNull().default(100),
    madDailyUploadKb: integer('mad_daily_upload_kb').notNull().default(204800),
    madDailyProtocolEntries: integer('mad_daily_protocol_entries').notNull().default(100),
    madCurriculumMaxKb: integer('mad_curriculum_max_kb').notNull().default(5120),
    // External tools of the school (PRV-2): minutes an access token lasts, and whether the points
    // of a grade proposal are kept for the teacher and the presidenza (never for families).
    clientTokenMinutes: smallint('client_token_minutes').notNull().default(480),
    clientKeepPoints: boolean('client_keep_points').notNull().default(true),
    // Colloqui generali (MEE-2): how many blocks with the same teacher a family may book for one
    // child on a general meeting afternoon; each afternoon keeps the number it was published with.
    meetingDayBlocksPerTeacher: smallint('meeting_day_blocks_per_teacher').notNull().default(1),
    // Not using the recovery course (REC-2): whether a student of age declares on their own, and
    // the days after the final scrutinio closed within which it is accepted (null: no deadline).
    recoveryOptOutByAdultStudent: boolean('recovery_opt_out_by_adult_student')
      .notNull()
      .default(true),
    recoveryOptOutDeadlineDays: smallint('recovery_opt_out_deadline_days'),
    // Convocations of substitutes from the graduatorie d'istituto (PERS-9): aspirants convoked at
    // once, hours to answer, whether who refused is skipped this year, whether who already has a
    // post of the school on those days is convoked too, what the e-mail says about answering.
    hiringConvokeCount: smallint('hiring_convoke_count').notNull().default(1),
    hiringResponseHours: smallint('hiring_response_hours').notNull().default(24),
    hiringExcludeRefusals: boolean('hiring_exclude_refusals').notNull().default(true),
    hiringOfferToEmployed: boolean('hiring_offer_to_employed').notNull().default(false),
    hiringContactNote: text('hiring_contact_note').notNull().default(''),
    // When families and staff may write messages (right to disconnect): weekdays and hours.
    messagingWeekdays: smallint('messaging_weekdays').array().notNull().default(sql`'{1,2,3,4,5}'`),
    messagingFrom: text('messaging_from').notNull().default('08:00'),
    messagingTo: text('messaging_to').notNull().default('19:00'),
    // Local time of the daily digest of notifications.
    digestTime: text('digest_time').notNull().default('18:00'),
    // The reminder of a booked meeting (MEE-3): days before the meeting (0 = the same day, null =
    // no reminder) and the local time it is sent.
    meetingReminderDays: smallint('meeting_reminder_days').default(1),
    meetingReminderTime: text('meeting_reminder_time').notNull().default('18:00'),
    // What the register adds up as extra hours of the teachers (PERS-14): the kinds of support
    // course whose meetings count (SUPPORT_COURSE_KINDS; one the register no longer knows is
    // skipped), and a signed substitution as one hour ('lesson') or its minutes ('minutes').
    extraHoursSupportKinds: text('extra_hours_support_kinds')
      .array()
      .notNull()
      .default(sql`'{recovery_course,help_desk}'`),
    extraHoursSubstitutionUnit: text('extra_hours_substitution_unit').notNull().default('lesson'),
    // What a push says on the lock screen (NOT-3): `kind` of news or only `generic` news.
    pushDetail: text('push_detail').notNull().default('kind'),
    // The daily register of protocol sent to preservation (PROT-1): through the conservatore
    // linked to the registro (`service`) or by hand on its portal (`manual`), whether a day with no
    // entry is sent too, and within how many working days after the day.
    preservationMode: text('preservation_mode').notNull().default('service'),
    preservationSendsEmptyDays: boolean('preservation_sends_empty_days').notNull().default(true),
    preservationDeadlineDays: smallint('preservation_deadline_days').notNull().default(1),
    // Whether the office works on Saturday, which then counts as a working day for the deadline.
    preservationWorkingSaturday: boolean('preservation_working_saturday').notNull().default(false),
    // Days of notice for convening a collegial body (school regulations).
    convocationNoticeDays: smallint('convocation_notice_days').notNull().default(5),
    // The notice by kind of body where the regulations set another ({"school_council": 7}); a
    // kind left out uses convocation_notice_days.
    convocationNoticeByKind: jsonb('convocation_notice_by_kind')
      .$type<Record<string, number>>()
      .notNull()
      .default({}),
    // Deadlines of PEI, PDP and PFI as MM-DD; null = the default of the domain
    // (packages/domain/src/student-plans.ts › DEFAULT_PLAN_DEADLINES).
    peiInitialDueOn: text('pei_initial_due_on'),
    peiInterimDueOn: text('pei_interim_due_on'),
    peiFinalDueOn: text('pei_final_due_on'),
    pdpInitialDueOn: text('pdp_initial_due_on'),
    pfiInitialDueOn: text('pfi_initial_due_on'),
    pfiFinalDueOn: text('pfi_final_due_on'),
    // The public organigram in Amministrazione trasparente (ORG-2, PublicOrganigramChoice of the
    // domain): off until the presidenza turns it on, with the leadership or not, the kinds of
    // assignment it shows and the section where it stands (D.Lgs. 33/2013, art. 13).
    publicOrganigram: boolean('public_organigram').notNull().default(false),
    publicOrganigramLeadership: boolean('public_organigram_leadership').notNull().default(true),
    publicOrganigramKinds: staffAssignmentKindEnum('public_organigram_kinds')
      .array()
      .notNull()
      .default(sql`'{deputy,site_head,strategic_function,referent,digital_animator,safety}'`),
    publicOrganigramSection: text('public_organigram_section')
      .notNull()
      .default('organizzazione/articolazione-uffici'),
    // The codes of the segnatura di protocollo (PROT-7, Linee guida AgID 2021, allegato 6): the
    // codice IPA of the school, of its AOO and of the protocol register, as on IndicePA. Null
    // until the school writes them: entries then carry no segnatura, never an invented code.
    protocolIpaCode: text('protocol_ipa_code'),
    protocolAooCode: text('protocol_aoo_code'),
    protocolRegisterCode: text('protocol_register_code'),
    // The kinds of plan whose approved version is notified to who signs it (PLAN-4,
    // `PlanSignNoticePolicy` of the domain): every kind at first; a school that signs the PEI on
    // paper at the GLO leaves it out.
    planSignNoticeKinds: studentPlanKindEnum('plan_sign_notice_kinds')
      .array()
      .notNull()
      .default(sql`'{pei,pdp,pfi,pfp}'`),
    // The reminder of an open deadline (PLAN-6): days before it, null = no reminders, and who
    // gets it (packages/domain/src/student-plans.ts › PLAN_REMINDER_RECIPIENTS).
    planReminderDays: smallint('plan_reminder_days').default(14),
    planReminderTo: text('plan_reminder_to')
      .array()
      .notNull()
      .default(sql`'{inclusion_referent,coordinator}'`),
    // The creditor printed on the pagoPA notice (PAG-3): the name (null = the school's name), the
    // codice fiscale of the school (11 digits, null = notices cannot be printed yet), the CBILL
    // code for home banking (null = none) and the contacts of the payments office.
    paymentCreditorName: text('payment_creditor_name'),
    paymentCreditorTaxCode: text('payment_creditor_tax_code'),
    paymentCbillCode: text('payment_cbill_code'),
    paymentCreditorInfo: text('payment_creditor_info'),
    // PEI, PDP, PFI and PFP signed in the register, on paper or both (HYB-6): 'register', 'paper' or
    // 'both' (ActChannel of the domain) for each kind; when a version counts as signed: 'any'
    // (one signer) or 'all' (packages/domain/src/plan-signatures.ts).
    planSignaturePei: text('plan_signature_pei').notNull().default('both'),
    planSignaturePdp: text('plan_signature_pdp').notNull().default('both'),
    planSignaturePfi: text('plan_signature_pfi').notNull().default('both'),
    planSignaturePfp: text('plan_signature_pfp').notNull().default('both'),
    planSignatureQuorum: text('plan_signature_quorum').notNull().default('any'),
    // The day's cover sheet for the ATA personnel (SUB-9, CoverSheetPolicy of the domain): which
    // roles see it, for their plesso ('campus') or the whole school ('school'), whether they may
    // mark «classe vigilata da me», whether the links per plesso without an account work.
    coverSheetProfiles: roleEnum('cover_sheet_profiles')
      .array()
      .notNull()
      .default(sql`'{school_assistant,dsga}'`),
    coverSheetScope: text('cover_sheet_scope').notNull().default('campus'),
    coverSheetSupervision: boolean('cover_sheet_supervision').notNull().default(false),
    coverSheetPublicLinks: boolean('cover_sheet_public_links').notNull().default(false),
    // Sessions and sign-in (SEC-3, SEC-5; SessionSettings of the contracts): the minutes without
    // use that close a session, how recent a sign-in must be for the sensitive actions (sign-in
    // methods, roles, handover), and the counter per account: failed passwords before the wait,
    // the first wait in seconds (it doubles), who in the school is told besides the person.
    sessionIdleMinutes: smallint('session_idle_minutes').notNull().default(60),
    sessionFreshMinutes: smallint('session_fresh_minutes').notNull().default(15),
    signInLockoutThreshold: smallint('sign_in_lockout_threshold').notNull().default(5),
    signInLockoutSeconds: integer('sign_in_lockout_seconds').notNull().default(60),
    signInLockoutNoticeRoles: roleEnum('sign_in_lockout_notice_roles')
      .array()
      .notNull()
      .default(sql`'{secretary}'`),
    // Accessibility (A11Y-16, Legge 4/2004): the school's statement on form.agid.gov.it and the
    // address that receives the reports of barriers; null until the presidenza sets them.
    accessibilityStatementUrl: text('accessibility_statement_url'),
    accessibilityContactEmail: text('accessibility_contact_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      'schools_grade_proposal_threshold_check',
      sql`${t.gradeProposalThreshold} > 0 and ${t.gradeProposalThreshold} <= 1`,
    ),
    check(
      'schools_lesson_weekdays_check',
      sql`cardinality(${t.lessonWeekdays}) > 0 and ${t.lessonWeekdays} <@ '{1,2,3,4,5,6,7}'::smallint[]`,
    ),
    check('schools_students_per_companion_check', sql`${t.studentsPerCompanion} > 0`),
    check(
      'schools_trip_disability_companion_ratio_check',
      sql`${t.tripDisabilityCompanionRatio} is null or ${t.tripDisabilityCompanionRatio} > 0`,
    ),
    check('schools_trip_class_away_check', sql`${t.tripClassAwayPercent} between 1 and 100`),
    check('schools_booking_max_minutes_check', sql`${t.bookingMaxMinutes} between 15 and 1440`),
    check(
      'schools_booking_max_repeat_weeks_check',
      sql`${t.bookingMaxRepeatWeeks} between 1 and 60`,
    ),
    check('schools_topic_correction_days_check', sql`${t.topicCorrectionDays} between 0 and 30`),
    check(
      'schools_public_organigram_section_check',
      sql`${t.publicOrganigramSection} ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*){0,2}$'`,
    ),
    check(
      'schools_meeting_day_blocks_check',
      sql`${t.meetingDayBlocksPerTeacher} between 1 and 10`,
    ),
    check(
      'schools_recovery_opt_out_deadline_check',
      sql`${t.recoveryOptOutDeadlineDays} is null or ${t.recoveryOptOutDeadlineDays} between 1 and 120`,
    ),
    check(
      'schools_hiring_check',
      sql`${t.hiringConvokeCount} between 1 and 20 and ${t.hiringResponseHours} between 1 and 168 and length(${t.hiringContactNote}) <= 500`,
    ),
    check(
      'schools_messaging_check',
      sql`${t.messagingWeekdays} <@ '{1,2,3,4,5,6,7}'::smallint[] and ${t.messagingFrom} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and ${t.messagingTo} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and ${t.messagingFrom} <= ${t.messagingTo}`,
    ),
    check('schools_digest_time_check', sql`${t.digestTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check('schools_client_token_minutes_check', sql`${t.clientTokenMinutes} between 15 and 1440`),
    check(
      'schools_session_settings_check',
      sql`${t.sessionIdleMinutes} between 5 and 720 and ${t.sessionFreshMinutes} between 1 and 240 and ${t.signInLockoutThreshold} between 3 and 50 and ${t.signInLockoutSeconds} between 10 and 3600`,
    ),
    check(
      'schools_meeting_reminder_check',
      sql`(${t.meetingReminderDays} is null or ${t.meetingReminderDays} between 0 and 14) and ${t.meetingReminderTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
    check(
      'schools_extra_hours_substitution_unit_check',
      sql`${t.extraHoursSubstitutionUnit} in ('lesson', 'minutes')`,
    ),
    check('schools_push_detail_check', sql`${t.pushDetail} in ('kind', 'generic')`),
    check(
      'schools_preservation_check',
      sql`${t.preservationMode} in ('service', 'manual') and ${t.preservationDeadlineDays} between 1 and 10`,
    ),
    check('schools_convocation_notice_check', sql`${t.convocationNoticeDays} between 0 and 60`),
    check(
      'schools_convocation_notice_by_kind_check',
      sql`jsonb_typeof(${t.convocationNoticeByKind}) = 'object'`,
    ),
    check(
      'schools_staff_absence_rules_check',
      sql`${t.staffAbsenceRules} is null or jsonb_typeof(${t.staffAbsenceRules}) = 'object'`,
    ),
    check(
      'schools_plan_deadlines_check',
      sql`${sql.join(
        [
          t.peiInitialDueOn,
          t.peiInterimDueOn,
          t.peiFinalDueOn,
          t.pdpInitialDueOn,
          t.pfiInitialDueOn,
          t.pfiFinalDueOn,
        ].map((c) => sql`coalesce(${c}, '01-01') ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'`),
        sql` and `,
      )}`,
    ),
    check(
      'schools_protocol_codes_check',
      sql`(${t.protocolIpaCode} is null or ${t.protocolIpaCode} ~ '^[a-z0-9_]{2,40}$') and (${t.protocolAooCode} is null or ${t.protocolAooCode} ~ '^[A-Z0-9_]{1,40}$') and (${t.protocolRegisterCode} is null or ${t.protocolRegisterCode} ~ '^[A-Z0-9_]{1,40}$')`,
    ),
    check(
      'schools_plan_reminder_check',
      sql`(${t.planReminderDays} is null or ${t.planReminderDays} between 0 and 120) and ${t.planReminderTo} <@ '{inclusion_referent,coordinator,pfi_tutor,principal}'::text[]`,
    ),
    check('schools_max_debt_subjects_check', sql`${t.maxDebtSubjects} >= 0`),
    check(
      'schools_religion_judgement_scale_check',
      sql`${t.religionJudgementScale} is null or cardinality(${t.religionJudgementScale}) between 2 and 12`,
    ),
    check(
      'schools_risk_dropout_audience_check',
      sql`${t.riskDropoutAudience} in ('class_teachers', 'coordinator', 'presidenza', 'off')`,
    ),
    check(
      'schools_tabellone_check',
      sql`${t.tabelloneSuspension} in ('shown', 'pending') and (${t.tabelloneVisibleDays} is null or ${t.tabelloneVisibleDays} between 1 and 366)`,
    ),
    check(
      'schools_emergency_protocol_check',
      sql`${t.emergencyProtocolPrefix} ~ '^[A-Z][A-Z0-9]{0,5}$' and ${t.emergencyProtocolNumbering} in ('year', 'register') and cardinality(${t.emergencyProtocolOpeners}) >= 1 and ${t.emergencyProtocolOpeners} <@ '{principal,dsga}'::role[]`,
    ),
    check(
      'schools_textbook_caps_check',
      sql`cardinality(${t.textbookCapsCents}) = 5 and 0 <= all(${t.textbookCapsCents}) and ${t.textbookCapTolerancePercent} between 0 and 100`,
    ),
    check(
      'schools_textbook_reductions_check',
      sql`${t.textbookMixedReductionPercent} between 0 and 100 and ${t.textbookDigitalReductionPercent} between 0 and 100`,
    ),
    check(
      'schools_textbook_loan_check',
      sql`${t.textbookLoanReturnBy} ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and (${t.textbookLoanIseeMaxCents} is null or ${t.textbookLoanIseeMaxCents} > 0) and ${t.textbookLoanMissingIsee} in ('exclude', 'last')`,
    ),
    check(
      'schools_textbook_export_separator_check',
      sql`${t.textbookExportSeparator} in ('semicolon', 'comma', 'tab')`,
    ),
    check('schools_pass_mark_check', sql`${t.passMark} between 1 and 10`),
    check(
      'schools_mad_check',
      sql`${t.madRetentionMonths} between 1 and 120 and ${t.madConfirmHours} between 1 and 720 and ${t.madResponseHours} between 1 and 720 and ${t.madOrder} in ('received', 'family_name')`,
    ),
    check(
      'schools_mad_limits_check',
      sql`${t.madDailySubmissions} between 1 and 10000 and ${t.madDailyUploadKb} between 16 and 10000000 and ${t.madDailyProtocolEntries} between 1 and 10000 and ${t.madCurriculumMaxKb} between 16 and 51200`,
    ),
    check(
      'schools_risk_check',
      sql`${t.riskAbsenceShare} > 0 and ${t.riskAbsenceShare} <= 1 and ${t.riskGradeDrop} > 0 and ${t.riskDisciplinaryNotes} > 0 and ${t.riskInsufficientSubjects} > 0`,
    ),
    check(
      'schools_attendance_warning_share_check',
      sql`${t.attendanceWarningShare} > 0 and ${t.attendanceWarningShare} <= 1`,
    ),
    check(
      'schools_subject_absence_whole_from_check',
      sql`${t.subjectAbsenceWholeFromMinutes} is null or ${t.subjectAbsenceWholeFromMinutes} between 1 and 120`,
    ),
    check('schools_tie_rule_check', sql`${t.tieRule} in ('chair_prevails', 'rejected')`),
    check(
      'schools_report_hour_rounding_check',
      sql`${t.reportHourRounding} in ('down', 'nearest', 'up')`,
    ),
    check(
      'schools_blank_ballots_rule_check',
      sql`${t.blankBallotsRule} in ('not_counted', 'counted')`,
    ),
    check(
      'schools_staff_attendance_check',
      sql`${t.staffClockRecording} in ('paper', 'digital', 'both') and ${t.staffToleranceMinutes} between 0 and 120 and ${t.staffOvertimeMinimumMinutes} between 0 and 240 and ${t.staffOvertimeBlockMinutes} between 1 and 60`,
    ),
    check('schools_staff_ata_decider_check', sql`${t.staffAtaDecider} in ('dsga', 'principal')`),
    check(
      'schools_staff_teacher_decider_check',
      sql`${t.staffTeacherDecider} in ('principal', 'deputy')`,
    ),
    check(
      'schools_delegate_roles_check',
      sql`${t.delegateRoles} <@ '{vice_principal,ds_collaborator}'::role[]`,
    ),
    check(
      'schools_register_override_roles_check',
      sql`${t.registerOverrideRoles} <@ '{secretary,dsga,admin_assistant_students}'::role[]`,
    ),
    check(
      'schools_publish_rules_check',
      sql`${t.publishSchoolRule} in ('admin', 'staff') and ${t.publishCampusRule} in ('admin', 'site_head', 'staff') and ${t.publishClassRule} in ('admin', 'coordinator', 'class_teachers') and ${t.publishPeopleRule} in ('admin', 'staff')`,
    ),
    check(
      'schools_staff_limits_check',
      sql`${t.staffHolidayDays} >= 0 and ${t.staffPersonalDays} >= 0 and ${t.staffLaw104DaysPerMonth} >= 0 and ${t.staffShortPermitMaxMinutes} > 0 and ${t.staffShortPermitMinutesPerYear} >= 0 and ${t.staffNoticeDays} >= 0`,
    ),
    check(
      'schools_hours_check',
      sql`${t.civicEducationMinutes} >= 0 and ${t.orientationMinutes} >= 0`,
    ),
    check(
      'schools_payment_creditor_check',
      sql`(${t.paymentCreditorTaxCode} is null or ${t.paymentCreditorTaxCode} ~ '^[0-9]{11}$') and (${t.paymentCbillCode} is null or ${t.paymentCbillCode} ~ '^[A-Z0-9]{5}$')`,
    ),
    check('schools_max_assessments_per_day_check', sql`${t.maxAssessmentsPerDay} > 0`),
    check(
      'schools_max_assessments_per_week_check',
      sql`${t.maxAssessmentsPerWeek} is null or ${t.maxAssessmentsPerWeek} > 0`,
    ),
  ],
);
