/**
 * Closed vocabularies of the register. They are stored in the database (Postgres enums) and
 * returned by the public API: add values at the end, never rename or remove one.
 */

/** What a person can be in a school; one person can hold several (teacher and parent). */
export const ROLES = [
  'principal',
  'vice_principal',
  'teacher',
  'class_coordinator',
  'secretary',
  'guardian',
  'student',
  'ds_collaborator',
  'dsga',
  'admin_assistant_students',
  'admin_assistant_staff',
  'technical_assistant',
  'school_assistant',
  'digital_animator',
  'civics_referent',
  'inclusion_referent',
  'pcto_referent',
] as const;
export type Role = (typeof ROLES)[number];

/** How the school year is split for assessments (trimestre, quadrimestre, pentamestre…). */
export const PERIOD_KINDS = ['term', 'semester', 'pentamester', 'other'] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

/**
 * Students taught together other than as a whole class: catholic religion and its alternative,
 * articulated classes, language groups, any custom grouping.
 */
export const STUDY_GROUP_KINDS = [
  'religion',
  'religion_alternative',
  'articulation',
  'language',
  'custom',
] as const;
export type StudyGroupKind = (typeof STUDY_GROUP_KINDS)[number];

/** The kind of teaching post (cattedra). */
export const TEACHING_KINDS = ['curricular', 'lab_codocent', 'support', 'religion'] as const;
export type TeachingKind = (typeof TEACHING_KINDS)[number];

export const GRADE_KINDS = ['written', 'oral', 'practical', 'graphic'] as const;
export type GradeKind = (typeof GRADE_KINDS)[number];

export const ATTENDANCE_KINDS = ['absence', 'late_entry', 'early_exit', 'hourly_absence'] as const;
export type AttendanceKind = (typeof ATTENDANCE_KINDS)[number];

export const NOTE_KINDS = ['disciplinary', 'didactic'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const GUARDIAN_RELATIONSHIPS = ['mother', 'father', 'legal_guardian', 'other'] as const;
export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];

/** A planned assessment (verifica) in the class agenda. */
export const ASSESSMENT_KINDS = ['written', 'oral', 'practical', 'graphic'] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];

/**
 * From when the teacher may show the class the paper of an assessment (PRV-1): from the day
 * after the test, from the day itself, or never (it stays with the teacher and the presidenza).
 */
export const ASSESSMENT_PAPER_RELEASES = ['day_after', 'assessment_day', 'never'] as const;
export type AssessmentPaperRelease = (typeof ASSESSMENT_PAPER_RELEASES)[number];

/** Who a communication (comunicazione, circolare) is addressed to. */
export const COMMUNICATION_SCOPES = ['school', 'class', 'people', 'campus'] as const;
export type CommunicationScope = (typeof COMMUNICATION_SCOPES)[number];

/**
 * Who may publish a communication of a scope (CONF-4), besides the administration, which always
 * may: `site_head` = the head of that plesso (incarico of the organigram), `coordinator` = the
 * coordinator of the class, `class_teachers` = every teacher of the class, `staff` = any member
 * of the staff, `admin` = only the administration. Each scope allows some of them.
 */
export const SCHOOL_PUBLISH_RULES = ['admin', 'staff'] as const;
export const CAMPUS_PUBLISH_RULES = ['admin', 'site_head', 'staff'] as const;
export const CLASS_PUBLISH_RULES = ['admin', 'coordinator', 'class_teachers'] as const;
export const PEOPLE_PUBLISH_RULES = ['admin', 'staff'] as const;

/** Within a class: its teachers, the guardians of its students, its students. */
export const CLASS_AUDIENCES = ['teachers', 'guardians', 'students'] as const;
export type ClassAudience = (typeof CLASS_AUDIENCES)[number];

/** A circular is drafted by the office, then signed and published by the principal. */
export const COMMUNICATION_STATUSES = ['draft', 'published'] as const;
export type CommunicationStatus = (typeof COMMUNICATION_STATUSES)[number];

/** What a circular asks its recipients to declare, beyond reading it. */
export const ADHESION_KINDS = ['strike', 'union_assembly', 'other'] as const;
export type AdhesionKind = (typeof ADHESION_KINDS)[number];

/** An answer to an adhesion request: undecided only where the rule allows it (strikes). */
export const ADHESION_CHOICES = ['join', 'not_join', 'undecided'] as const;
export type AdhesionChoice = (typeof ADHESION_CHOICES)[number];

/**
 * Plans of a student: PEI (L. 104/1992, D.Lgs. 66/2017) and PDP (L. 170/2010), restricted; PFI,
 * the individual training project of the vocational courses (D.Lgs. 61/2017, art. 5); PFP, the
 * personalised training project of a high-level student-athlete (DM 279/2018 and the yearly note
 * of the Ministry).
 */
export const STUDENT_PLAN_KINDS = ['pei', 'pdp', 'pfi', 'pfp'] as const;
export type StudentPlanKind = (typeof STUDENT_PLAN_KINDS)[number];

/**
 * A dedicated motive of a justification, beside its free text: a competition or a training of a
 * student-athlete with a PFP. Add-only; a justification without one is the ordinary kind.
 */
export const JUSTIFICATION_MOTIVES = ['sport_competition', 'sport_training'] as const;
export type JustificationMotive = (typeof JUSTIFICATION_MOTIVES)[number];

/**
 * In which capacity a teacher signs an hour: from their teaching post (curricular, ITP in
 * co-teaching, support, religion), or as a substitute (supplenza) authorised for that hour.
 */
export const SIGNATURE_ROLES = [
  'curricular',
  'lab_codocent',
  'support',
  'religion',
  'substitute',
] as const;
export type SignatureRole = (typeof SIGNATURE_ROLES)[number];

/**
 * Who authorised a late entry or an early exit: the teacher in class, the presidenza, a
 * guardian's request (in person or written), or a standing permission granted by the presidenza.
 */
export const ATTENDANCE_AUTHORISATIONS = [
  'teacher',
  'admin',
  'guardian_request',
  'standing_permission',
] as const;
export type AttendanceAuthorisation = (typeof ATTENDANCE_AUTHORISATIONS)[number];

/**
 * Why a student is out of the classroom for a school activity, while present for the register:
 * PCTO, orientation, help desk (sportello), a competition, an assembly, something else.
 */
export const OUT_OF_CLASS_KINDS = [
  'pcto',
  'orientation',
  'help_desk',
  'competition',
  'assembly',
  'other',
  // Computed from the participants of a field trip, never entered by hand.
  'field_trip',
] as const;
export type OutOfClassKind = (typeof OUT_OF_CLASS_KINDS)[number];

/**
 * The choice about Catholic religion teaching (IRC) for a school year, as in the enrolment form:
 * attending it, or one of the options for those who do not (alternative activity, individual
 * study with a teacher, individual study without one, leaving school during those hours).
 */
export const RELIGION_CHOICES = [
  'catholic_religion',
  'alternative_activity',
  'assisted_study',
  'unassisted_study',
  'leave_school',
] as const;
export type ReligionChoice = (typeof RELIGION_CHOICES)[number];

/** What a student is exempted from, between two dates (e.g. physical education practice). */
export const EXEMPTION_KINDS = ['physical_education_practice', 'other'] as const;
export type ExemptionKind = (typeof EXEMPTION_KINDS)[number];

/** A standing permission: leaving early or entering late at a fixed time on given weekdays. */
export const STANDING_PERMISSION_KINDS = ['early_exit', 'late_entry'] as const;
export type StandingPermissionKind = (typeof STANDING_PERMISSION_KINDS)[number];

/**
 * What happened to the whole class on a day, as an annotation of the class register: a class
 * assembly, a strike, a field trip (uscita didattica), an evacuation drill, a communication read
 * in class, something else.
 */
export const CLASS_EVENT_KINDS = [
  'class_assembly',
  'strike',
  'field_trip',
  'evacuation_drill',
  'communication_read',
  'other',
  /** The whole class is away on a work placement (stage, PCTO): its teachers are free. */
  'work_placement',
  /**
   * The class enters later than its timetable, in these hours (decided that morning to cover an
   * absence, SUB-6): its teachers of those hours are free, the hour needs no substitute.
   */
  'late_entry',
  /** The class leaves earlier than its timetable, in these hours (SUB-6). */
  'early_exit',
] as const;
export type ClassEventKind = (typeof CLASS_EVENT_KINDS)[number];

/** The body that decides a disciplinary measure: the class council or the school council. */
export const DISCIPLINARY_BODIES = ['class_council', 'school_council'] as const;
export type DisciplinaryBody = (typeof DISCIPLINARY_BODIES)[number];

/**
 * Disciplinary measures (provvedimenti disciplinari): a written warning, a suspension (removal
 * from the school community for some days), a suspension with obligation to attend, community
 * service (attività in favore della comunità scolastica), other.
 */
export const DISCIPLINARY_MEASURE_KINDS = [
  'warning',
  'suspension',
  'suspension_with_attendance',
  'community_service',
  'other',
] as const;
export type DisciplinaryMeasureKind = (typeof DISCIPLINARY_MEASURE_KINDS)[number];

/**
 * Lessons that count towards hours the law asks for across subjects: Educazione civica
 * (L. 92/2019) and orientation (orientamento, DM 328/2022).
 */
export const LESSON_TAGS = ['civic_education', 'orientation'] as const;
export type LessonTag = (typeof LESSON_TAGS)[number];

/** Health notes the class teachers must know for a student's safety (restricted, audited). */
export const HEALTH_NOTE_KINDS = ['life_saving_medication', 'severe_allergy', 'other'] as const;
export type HealthNoteKind = (typeof HEALTH_NOTE_KINDS)[number];

/**
 * Measures of a PEI or PDP a teacher applies in class and in assessments: compensatory tools
 * (strumenti compensativi) and dispensatory measures (misure dispensative), L. 170/2010, art. 5.
 */
export const PLAN_MEASURE_KINDS = ['compensatory', 'dispensatory'] as const;
export type PlanMeasureKind = (typeof PLAN_MEASURE_KINDS)[number];

/**
 * Days without lessons entered by the school: a local holiday (the patron saint), the vacations
 * of the regional calendar, a closure decided by the school council, an extraordinary suspension
 * (elections, weather alert, an order of the mayor). National holidays are computed, not entered.
 */
export const CALENDAR_CLOSURE_KINDS = [
  'local_holiday',
  'vacation',
  'school_closure',
  'suspension',
] as const;
export type CalendarClosureKind = (typeof CALENDAR_CLOSURE_KINDS)[number];

/**
 * How the annual timetable (monte ore) is computed: weekly hours × teaching weeks (33, as in the
 * ordinamenti), or the lesson days of the school calendar with the hours of the timetable.
 */
export const ANNUAL_MINUTES_BASES = ['teaching_weeks', 'calendar'] as const;
export type AnnualMinutesBasis = (typeof ANNUAL_MINUTES_BASES)[number];

/**
 * Outcome of the final scrutinio for a student: admitted to the next year (or to the State exam
 * in the fifth year), not admitted, judgement suspended until the recovery tests (sospensione del
 * giudizio, not in the fifth year), not assessed because the year is not valid (attendance).
 */
export const FINAL_OUTCOMES = [
  'admitted',
  'not_admitted',
  'suspended_judgement',
  'year_not_valid',
] as const;
export type FinalOutcome = (typeof FINAL_OUTCOMES)[number];

/** Outcome of the completion of the final scrutinio after the recovery tests (September). */
export const DEFERRED_OUTCOMES = ['admitted', 'not_admitted'] as const;
export type DeferredOutcome = (typeof DEFERRED_OUTCOMES)[number];

/**
 * Support activities beyond the lessons: a recovery course (corso di recupero) for the debts or
 * the insufficiencies of a period, a help desk (sportello didattico), an enrichment course
 * (potenziamento).
 */
export const SUPPORT_COURSE_KINDS = ['recovery_course', 'help_desk', 'enrichment'] as const;
export type SupportCourseKind = (typeof SUPPORT_COURSE_KINDS)[number];

/** How a student came out of a support course, as judged by its teacher. */
export const SUPPORT_OUTCOMES = ['recovered', 'partially_recovered', 'not_recovered'] as const;
export type SupportOutcome = (typeof SUPPORT_OUTCOMES)[number];

/**
 * Who declared that the student will not use the recovery course of a debt (REC-2): a guardian,
 * the student of age, the office recording a declaration delivered on paper.
 */
export const RECOVERY_OPT_OUT_DECLARERS = ['guardian', 'student', 'office'] as const;
export type RecoveryOptOutDeclarer = (typeof RECOVERY_OPT_OUT_DECLARERS)[number];

/**
 * What the guardians of a student of age (maggiorenne) still see, as the school decides: the
 * whole record, only the communications addressed to families, nothing.
 */
export const ADULT_GUARDIAN_ACCESS = ['full', 'communications_only', 'none'] as const;
export type AdultGuardianAccess = (typeof ADULT_GUARDIAN_ACCESS)[number];

/**
 * Forms a family (or a student of age) accepts or refuses: an authorisation (a trip, an
 * activity), a release for photos and videos, joining an initiative (adesione), something else.
 */
export const CONSENT_FORM_KINDS = [
  'authorisation',
  'photo_release',
  'participation',
  'other',
] as const;
export type ConsentFormKind = (typeof CONSENT_FORM_KINDS)[number];

export const CONSENT_ANSWERS = ['accepted', 'refused'] as const;
export type ConsentAnswer = (typeof CONSENT_ANSWERS)[number];

/** A field trip within the school day (uscita didattica) or a trip of one or more days. */
export const FIELD_TRIP_KINDS = ['outing', 'study_trip'] as const;
export type FieldTripKind = (typeof FIELD_TRIP_KINDS)[number];

/**
 * Why a member of staff is absent, as the presidenza needs to know it: illness, leave (ferie,
 * congedi), a short permit to be recovered (permesso breve), training, a strike, union
 * activities, other. Restricted to the administration.
 */
/**
 * The first fixed kinds of hour at disposal (SUB-4, 7/11), kept only for the column of the old
 * rows: since 8/11 every school names and orders its own types (`availability_types`).
 */
export const AVAILABILITY_KINDS = [
  'disposal',
  'enhancement',
  'project',
  'support_disposal',
] as const;
export type AvailabilityKind = (typeof AVAILABILITY_KINDS)[number];

/**
 * The criteria the cover dashboard can rank candidates by (`rankCandidates` in `cover.ts`). They
 * are what the register knows how to compare; which ones count, and in which order, the school
 * decides. This order is only the suggested default.
 */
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
export type CoverCriterion = (typeof COVER_CRITERIA)[number];

export const STAFF_ABSENCE_KINDS = [
  'illness',
  'leave',
  'short_permit',
  'training',
  'strike',
  'union',
  'other',
] as const;
export type StaffAbsenceKind = (typeof STAFF_ABSENCE_KINDS)[number];

/**
 * Movements of the hour bank (banca delle ore): hours a teacher owes (a short permit to recover),
 * hours given back (a substitution done to recover them), a correction.
 */
export const HOUR_BANK_KINDS = ['owed', 'recovered', 'adjustment'] as const;
export type HourBankKind = (typeof HOUR_BANK_KINDS)[number];

/**
 * How an hour of an absent teacher was given (SUB-6): a plain substitution (`cover`), or an
 * anticipation (`anticipation`): the teacher of the class's last hour does it now and the class
 * leaves an hour earlier. Add at the end, never rename.
 */
export const SUBSTITUTION_KINDS = ['cover', 'anticipation'] as const;
export type SubstitutionKind = (typeof SUBSTITUTION_KINDS)[number];

/**
 * How who anticipates signs the hour they do now (SUB-8): their own subject, in their own role
 * (`own_subject`, the starting value), or as the substitute of the absent teacher (`substitute`).
 * A choice of the school. Add at the end, never rename.
 */
export const ANTICIPATION_SIGNATURES = ['own_subject', 'substitute'] as const;
export type AnticipationSignature = (typeof ANTICIPATION_SIGNATURES)[number];

/** What the school notifies people about. Add at the end, never rename. */
export const NOTIFICATION_KINDS = [
  'grade',
  'absence',
  'note',
  'communication',
  'meeting',
  'consent_request',
  'message',
  'payment',
  /** The first access of a person added without a password: a link to choose it. */
  'invitation',
  /** An appointment (nomina) of the principal to accept or decline. */
  'appointment',
  /** An hour to cover for an absent colleague (supplenza), usually the same day. */
  'substitution',
  /**
   * A request of the personnel desk (PERS-1): to who decides when submitted, to the applicant when
   * decided. Never its kind, which can reveal health or a strike.
   */
  'staff_request',
  /** A certificate or a declaration issued to the person (PERS-11): the id only. */
  'staff_certificate',
  /**
   * An approved version of a PEI, PDP or PFI that waits for the family's signature (PLAN-4):
   * only the plan's id, never its kind nor content, which reveal health.
   */
  'plan_to_sign',
  /**
   * A legal deadline of a PEI, PDP or PFI coming (PLAN-6), to whom the school chose (the
   * inclusion referent and the coordinator at first), once per deadline. Never the content.
   */
  'plan_deadline',
  /**
   * A notice about the person's own account (SEC-2): a school added them to the register, or
   * registered their codice fiscale. By email, at once, never a choice: who did not expect it
   * calls the school.
   */
  'account_notice',
  /**
   * Too many wrong passwords on an account (SEC-3): sign-in waits. To the person and to whom the
   * school chose (the secretary at first); the user id only, never the address of the attempts.
   */
  'sign_in_lockout',
  /**
   * The public MAD form reached one of the school's daily caps (SEC-12): to the office of the
   * personnel, once a day per cap. Never who wrote.
   */
  'mad_limit',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_CHANNELS = ['email', 'push'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

/** Each notification at once, gathered in a daily digest, or not at all. */
export const NOTIFICATION_MODES = ['immediate', 'digest', 'off'] as const;
export type NotificationMode = (typeof NOTIFICATION_MODES)[number];

/**
 * What a push notification says on the lock screen, as the school decides (NOT-3): the kind of
 * news («Un nuovo voto sul registro») or only that there is one. Never the act itself.
 */
export const PUSH_DETAILS = ['kind', 'generic'] as const;
export type PushDetail = (typeof PUSH_DETAILS)[number];

/**
 * What a file can be attached to: its read permission is the one of that act. Add kinds at the
 * end as modules need them.
 */
export const ATTACHMENT_OWNER_KINDS = [
  'communication',
  'homework',
  'consent_form',
  'student_plan',
  'scrutiny_minutes',
  'school_document',
  'meeting_minutes',
  'protocol_entry',
  'public_notice',
  'transparency_item',
  /** The unredacted original of an act of the albo: for the office, never public. */
  'public_notice_original',
  /**
   * The paper of a planned assessment (the composer's file, its print, its Word copy): for its
   * teacher and the presidenza until the teacher releases it to the class after the date (PRV-1).
   */
  'assessment',
  /** A request of the personnel desk: for the applicant and who decides it, reserved. */
  'staff_request',
  /** The signed signature sheet of a day's substitutions, scanned (SUB-7): for the office. */
  'substitution_sheet',
  /** A consent answer signed on paper and recorded by the office, scanned (HYB-2): for the office. */
  'consent_paper_answer',
  /**
   * The signed sheet of a circular, scanned (HYB-3), attached to the circular: for the office and
   * the presidenza (a strike's, with its adhesions: for who manages the personnel).
   */
  'circular_sheet',
  /** The scan of a paper justification (booklet page, signed form), HYB-4: staff of the class. */
  'justification',
  /**
   * The paper form of a pickup delegation, scanned with the copy of the delegate's identity
   * document (HYB-5): personal data, for the office and whoever checks the exit (the class).
   */
  'pickup_delegation',
  /** The paper request of a standing permission signed by the family, scanned (HYB-5). */
  'standing_permission_request',
  /** The paper request of an early exit signed by the family, scanned (HYB-5). */
  'early_exit_request',
  /** The signed attendance sheet of a meeting, scanned (HYB-7): read like the meeting. */
  'meeting_attendance_sheet',
  /** The minutes of a meeting signed on paper, scanned (HYB-7): read like the minutes. */
  'meeting_minutes_paper',
  /** The minutes of a scrutinio signed on paper, scanned (HYB-7): read like the minutes. */
  'scrutiny_minutes_paper',
  /** The tabellone of a scrutinio signed on paper, scanned (HYB-7): for the council. */
  'scrutiny_board_paper',
  /** The receipt of a disciplinary measure, signed by the family on paper, scanned (HYB-8). */
  'disciplinary_measure_delivery',
  /** An appeal to the organo di garanzia that came on paper or by PEC, scanned (HYB-8). */
  'disciplinary_appeal',
  /** The pagella handed over and signed on paper, scanned (HYB-10): for the office. */
  'report_card_receipt',
  /** The class's sheet of the day, signed on paper and scanned (HYB-11): office and class teachers. */
  'class_day_sheet',
  /** The ticked evacuation sheet of a roll call, scanned (HYB-11): office and class teachers. */
  'evacuation_roll_call',
] as const;
export type AttachmentOwnerKind = (typeof ATTACHMENT_OWNER_KINDS)[number];

/**
 * Documents a teacher or a class council writes: the annual work plan (piano di lavoro), the
 * programme actually taught (programma svolto), the final report (relazione finale), the
 * document of 15 May of a fifth class (documento del consiglio di classe); `custom` is filled
 * from a template of the school (DOC-3), on the object of the template's scope. Add at the end.
 */
export const DOCUMENT_KINDS = [
  'work_plan',
  'taught_programme',
  'final_report',
  'may_15_document',
  'custom',
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_STATUSES = ['draft', 'submitted', 'approved'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/**
 * Collegial bodies (organi collegiali): the class council, the teachers' board (collegio dei
 * docenti), a department, the school council (consiglio d'istituto), its executive board (giunta),
 * the guarantee body (organo di garanzia), any other committee.
 */
export const BODY_KINDS = [
  'class_council',
  'teachers_board',
  'department',
  'school_council',
  'executive_board',
  'guarantee_body',
  'committee',
  /** Working group for the inclusion of one student (GLO, D.I. 182/2020, art. 3). */
  'glo',
] as const;
export type BodyKind = (typeof BODY_KINDS)[number];

/** How someone sits in a body. */
export const BODY_MEMBER_ROLES = [
  'chair',
  'secretary',
  'teacher',
  'parent_rep',
  'student_rep',
  'staff_rep',
  'member',
] as const;
export type BodyMemberRole = (typeof BODY_MEMBER_ROLES)[number];

/** Who elects and is elected: parents, students, teachers, administrative and auxiliary staff. */
export const ELECTORAL_CATEGORIES = ['parent', 'student', 'teacher', 'staff'] as const;
export type ElectoralCategory = (typeof ELECTORAL_CATEGORIES)[number];

/**
 * Why an enrollment in a class ended: transferred to another school, withdrawn (ritiro), moved
 * to another class of the school, end of the school year, other.
 */
export const ENROLLMENT_END_REASONS = [
  'transferred',
  'withdrawn',
  'class_change',
  'year_end',
  'other',
] as const;
export type EnrollmentEndReason = (typeof ENROLLMENT_END_REASONS)[number];

/** What a CSV import brings in. */
export const IMPORT_KINDS = ['students', 'guardians', 'teachers'] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

/** What can be booked: a room, a laboratory, the gym, a device (or a set of them), other. */
export const RESOURCE_KINDS = ['room', 'lab', 'gym', 'device', 'other'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];
/** A booking of a resource that needs approval is `pending` until the school approves it. */
export const RESOURCE_BOOKING_STATUSES = ['pending', 'approved'] as const;
export type ResourceBookingStatus = (typeof RESOURCE_BOOKING_STATUSES)[number];

/** A textbook for next year: a new adoption, or the confirmation of one already in use. */
export const ADOPTION_KINDS = ['new_adoption', 'confirmation'] as const;
export type AdoptionKind = (typeof ADOPTION_KINDS)[number];

/**
 * The format of a textbook (DM 781/2013, allegato): printed with digital content (tipo a),
 * printed and digital with digital content (mixed, tipo b), digital only with digital content
 * (tipo c). The mixed and digital formats lower the spending cap of the class.
 */
export const TEXTBOOK_FORMATS = ['print_with_digital', 'mixed', 'digital'] as const;
export type TextbookFormat = (typeof TEXTBOOK_FORMATS)[number];

/** Proposed by the teachers, approved or rejected by the teachers' board (collegio). */
export const ADOPTION_STATUSES = ['proposed', 'approved', 'rejected'] as const;
export type AdoptionStatus = (typeof ADOPTION_STATUSES)[number];

/**
 * The state of a copy the school lends (comodato d'uso): recorded when it enters the stock and
 * at every return. A `damaged` or `lost` copy is not lent again.
 */
export const TEXTBOOK_COPY_CONDITIONS = ['new', 'good', 'worn', 'damaged', 'lost'] as const;
export type TextbookCopyCondition = (typeof TEXTBOOK_COPY_CONDITIONS)[number];

/** A family's request for books on loan: submitted, then granted or refused by the school. */
export const TEXTBOOK_LOAN_REQUEST_STATUSES = ['submitted', 'granted', 'refused'] as const;
export type TextbookLoanRequestStatus = (typeof TEXTBOOK_LOAN_REQUEST_STATUSES)[number];

/**
 * How the requests for books on loan are ranked: the criteria the school deliberated, first to
 * last. `isee`: lower ISEE first (requests without it after); `dependent_children`: more children
 * in the household first; `first_year`: students of the first year of course first;
 * `submitted_at`: who asked first.
 */
export const TEXTBOOK_LOAN_CRITERIA = [
  'isee',
  'dependent_children',
  'first_year',
  'submitted_at',
] as const;
export type TextbookLoanCriterion = (typeof TEXTBOOK_LOAN_CRITERIA)[number];

/**
 * With an ISEE threshold, what happens to a request that does not declare the ISEE: left out of
 * the ranking (`exclude`) or ranked after those that declare it (`last`). The school's choice.
 */
export const TEXTBOOK_LOAN_MISSING_ISEE = ['exclude', 'last'] as const;
export type TextbookLoanMissingIsee = (typeof TEXTBOOK_LOAN_MISSING_ISEE)[number];

/** Help with the books received for a student: a contribution in money or a book voucher. */
export const TEXTBOOK_AID_KINDS = ['contribution', 'voucher'] as const;
export type TextbookAidKind = (typeof TEXTBOOK_AID_KINDS)[number];

/**
 * Which approval of a plan this is: the first of the year (PEI by the GLO, PDP and PFI by the
 * class council), the interim review, the final review of the year.
 */
export const PLAN_APPROVAL_STAGES = ['initial', 'interim_review', 'final_review'] as const;
export type PlanApprovalStage = (typeof PLAN_APPROVAL_STAGES)[number];

/** How the family takes an approved plan: having read it (presa visione) or signing it. */
export const PLAN_SIGNATURE_KINDS = ['acknowledged', 'signed'] as const;
export type PlanSignatureKind = (typeof PLAN_SIGNATURE_KINDS)[number];

/** On whose behalf a plan is signed: a guardian, or the student themselves (PFI, or of age). */
export const PLAN_SIGNATURE_ROLES = ['guardian', 'self'] as const;
export type PlanSignatureRole = (typeof PLAN_SIGNATURE_ROLES)[number];

/**
 * Who signs the plan of a student of age, as the school decides: the `student` alone, or the
 * student and, besides, the guardians who still see their record (`student_and_guardians`).
 */
export const ADULT_PLAN_SIGNERS = ['student', 'student_and_guardians'] as const;
export type AdultPlanSigners = (typeof ADULT_PLAN_SIGNERS)[number];

/** Where a legal deadline of a plan stands: met, met late, still open, missed. */
export const PLAN_DEADLINE_STATUSES = ['done', 'done_late', 'pending', 'overdue'] as const;
export type PlanDeadlineStatus = (typeof PLAN_DEADLINE_STATUSES)[number];

/** The outcome of an open vote (votazione palese) on a deliberation. */
export const DELIBERATION_OUTCOMES = ['approved', 'rejected'] as const;
export type DeliberationOutcome = (typeof DELIBERATION_OUTCOMES)[number];

/**
 * The acts a deliberation authorises: a justification or a standing permission counted as a
 * derogation for year validity, a textbook adoption, the school's limits on assessments.
 */
export const DELIBERATION_LINK_KINDS = [
  'justification',
  'standing_permission',
  'textbook_adoption',
  'assessment_limits',
  /** The motivated deliberation that lets the books of a year of course go over the cap. */
  'textbook_cap_motivation',
] as const;
export type DeliberationLinkKind = (typeof DELIBERATION_LINK_KINDS)[number];

/** How the chair voted: it breaks a tie when the rule says so. */
export const VOTE_CHOICES = ['for', 'against', 'abstain'] as const;
export type VoteChoice = (typeof VOTE_CHOICES)[number];
/** How a body voted: by show of hands (`open`) or by ballot (`secret`, DEL-1). */
export const VOTING_MODES = ['open', 'secret'] as const;
export type VotingMode = (typeof VOTING_MODES)[number];

/**
 * The direction of a protocol entry (registro di protocollo, DPR 445/2000, art. 53): a document
 * received, one sent, or one exchanged between the school's own offices.
 */
export const PROTOCOL_DIRECTIONS = ['incoming', 'outgoing', 'internal'] as const;
export type ProtocolDirection = (typeof PROTOCOL_DIRECTIONS)[number];

/**
 * The kind of an act published on the albo online (L. 69/2009, art. 32): a decree or
 * determination of the principal, a deliberation of a collegial body, a call or notice (bandi e
 * avvisi, selections of personnel or of providers), a ranking (graduatoria), a contract award,
 * another act. The kind sets the default period of publication.
 */
export const PUBLIC_NOTICE_KINDS = [
  'decree',
  'deliberation',
  'call',
  'ranking',
  'award',
  'other',
] as const;
export type PublicNoticeKind = (typeof PUBLIC_NOTICE_KINDS)[number];

/**
 * Where an act of the albo stands, from its dates and today (no job moves it): not yet on the
 * albo, in publication, in the historical archive once its period ended, or annulled.
 */
export const PUBLIC_NOTICE_STATUSES = ['scheduled', 'published', 'archived', 'cancelled'] as const;
export type PublicNoticeStatus = (typeof PUBLIC_NOTICE_STATUSES)[number];

/**
 * What a member of staff asks for or communicates at the personnel desk (sportello): ferie, a
 * paid permit (exams, bereavement, marriage…), a permit for personal or family reasons, a short
 * permit to be recovered, a permit of L. 104/1992, a union permit, a leave (congedo), an illness
 * notice, the participation in a strike. Restricted to the applicant and the administration.
 */
export const STAFF_REQUEST_KINDS = [
  'holiday',
  'paid_permit',
  'personal_permit',
  'short_permit',
  'law_104_permit',
  'union_permit',
  'leave',
  'illness',
  'strike',
  /**
   * A certificate of service or a declaration asked to the office (PERS-11): issued, not decided;
   * the dates are the period it is about.
   */
  'certificate',
] as const;
export type StaffRequestKind = (typeof STAFF_REQUEST_KINDS)[number];

/**
 * What the office of the personnel issues to a member of staff (PERS-11): the certificate of
 * service (periods, qualification, hours, from the legal position) or a declaration written from
 * one of the school's models.
 */
export const STAFF_CERTIFICATE_KINDS = ['service', 'declaration'] as const;
export type StaffCertificateKind = (typeof STAFF_CERTIFICATE_KINDS)[number];

/**
 * The form of a certificate: a digital act (the PDF is the original, kept with its fingerprint and
 * sent to the person) or a paper one (the PDF is printed, signed by hand and handed over). The
 * school chooses (`StaffCertificatePolicy`).
 */
export const STAFF_CERTIFICATE_FORMS = ['digital', 'paper'] as const;
export type StaffCertificateForm = (typeof STAFF_CERTIFICATE_FORMS)[number];

/**
 * Where a request stands: waiting for the decision, approved or rejected (once), or recorded at
 * once when nobody approves it (an illness notice, a strike). A withdrawn one is cancelled.
 */
export const STAFF_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'recorded'] as const;
export type StaffRequestStatus = (typeof STAFF_REQUEST_STATUSES)[number];

/**
 * What a pagoPA payment notice (avviso di pagamento) is for: a contribution to the school (in
 * most cases voluntary), a field trip or study trip, the school insurance, something else.
 */
export const PAYMENT_PURPOSES = ['contribution', 'trip', 'insurance', 'other'] as const;
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

/**
 * Where a payment notice stands: to be paid, paid (as the payment partner reported), expired
 * (computed: not paid after its due date), cancelled with a reason, refunded (paid, then the
 * money given back with a reason: PAG-6). Values are added, never renamed.
 */
export const PAYMENT_STATUSES = ['to_pay', 'paid', 'expired', 'cancelled', 'refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/**
 * A standing assignment of the organigram (incarico) of a school year: a collaborator of the
 * principal, the head of a plesso, a funzione strumentale (CCNL Scuola, art. 33), a referent, the
 * PCTO tutor of a class, a work placement tutor, the digital animator (PNSD), a figure of the
 * safety at work (RSPP, preposto, addetti, D.Lgs. 81/2008), something else. Working groups and
 * committees are collegial bodies, not assignments.
 */
export const STAFF_ASSIGNMENT_KINDS = [
  'deputy',
  'site_head',
  'strategic_function',
  'referent',
  'pcto_tutor',
  'work_placement_tutor',
  'digital_animator',
  'safety',
  'other',
] as const;
export type StaffAssignmentKind = (typeof STAFF_ASSIGNMENT_KINDS)[number];

/**
 * The allocations of the accessory compensation fund (MOF, Miglioramento dell'offerta formativa)
 * of a school year, as notified by the Ministry: the school fund (FIS), the funzioni strumentali,
 * the specific tasks of the ATA personnel, the hours beyond the timetable to cover absent
 * colleagues, the complementary activities of physical education, the areas at risk, the
 * valorisation of the personnel, something else (e.g. a residue of the previous year).
 */
export const MOF_FUND_KINDS = [
  'school_fund',
  'strategic_functions',
  'ata_specific_tasks',
  'extra_hours',
  'sports',
  'risk_areas',
  'staff_valorisation',
  'other',
] as const;
export type MofFundKind = (typeof MOF_FUND_KINDS)[number];

/** How a line of the bargaining is paid: hours at an hourly rate, or a lump sum (forfait). */
export const COMPENSATION_BASES = ['hourly', 'lump_sum'] as const;
export type CompensationBasis = (typeof COMPENSATION_BASES)[number];

/**
 * What the register knows of the work paid by a line of the bargaining (COMP-4): the meetings
 * held of the recovery courses, of the help desks (sportelli) and of the enrichment courses, the
 * PCTO activities recorded as school tutor, the hours of cover beyond the timetable (ore
 * eccedenti). Which of them a line pays, the school decides line by line (none by default): the
 * report of an appointment on it is then proposed from them. Add at the end, never rename.
 */
export const REPORT_SOURCES = [
  'recovery_course',
  'help_desk',
  'enrichment',
  'pcto_tutoring',
  'cover_extra_hours',
] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];

/**
 * How the minutes the register knows become the whole hours of a report: down (never an hour not
 * done, the default), to the nearest, up. The school chooses. Add at the end, never rename.
 */
export const REPORT_HOUR_ROUNDINGS = ['down', 'nearest', 'up'] as const;
export type ReportHourRounding = (typeof REPORT_HOUR_ROUNDINGS)[number];

/** An appointment (nomina) of the principal: issued, then accepted or declined by the person. */
export const APPOINTMENT_STATUSES = ['issued', 'accepted', 'declined'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/**
 * The legal position of a member of the personnel (qualifica): a teacher, a teacher of Catholic
 * religion, the principal, and the ATA profiles of the CCNL Istruzione e ricerca 2019-21 by area:
 * collaboratori (school assistant), operatori (school operator, from 2027/28; agrarian services
 * operator, the old farm worker), assistenti (administrative, technical, cook, nurse, wardrobe
 * keeper), funzionari ed elevata qualificazione (DSGA, officer). Add values, never rename.
 */
export const STAFF_QUALIFICATIONS = [
  'teacher',
  'religion_teacher',
  'principal',
  'dsga',
  'admin_assistant',
  'technical_assistant',
  'school_assistant',
  'cook',
  'nurse',
  'wardrobe_keeper',
  'farm_worker',
  'other',
  'school_operator',
  'officer',
] as const;
export type StaffQualification = (typeof STAFF_QUALIFICATIONS)[number];

/**
 * The kind of employment: permanent (tempo indeterminato), fixed term to 31 August (supplenza
 * annuale) or to 30 June (fino al termine delle attività didattiche), a short substitution
 * (supplenza breve e saltuaria), something else.
 */
export const EMPLOYMENT_KINDS = [
  'permanent',
  'fixed_term_august',
  'fixed_term_june',
  'short_term',
  'other',
] as const;
export type EmploymentKind = (typeof EMPLOYMENT_KINDS)[number];

/**
 * Who a supplenza from the graduatorie d'istituto hires (PERS-9): a teacher, or an ATA profile
 * with its role in the register. Add values, never rename.
 */
export const HIRING_ROLES = [
  'teacher',
  'technical_assistant',
  'school_assistant',
  'admin_assistant_students',
  'admin_assistant_staff',
] as const;
export type HiringRole = (typeof HIRING_ROLES)[number];

/** The answer of an aspirant to a convocation, recorded by the office. */
export const HIRING_ANSWERS = ['accepted', 'refused'] as const;
export type HiringAnswer = (typeof HIRING_ANSWERS)[number];

/** Where a convocation is: waiting, past its deadline without an answer, answered, withdrawn. */
export const CONVOCATION_STATES = [
  'pending',
  'expired',
  'accepted',
  'refused',
  'withdrawn',
] as const;
export type ConvocationState = (typeof CONVOCATION_STATES)[number];

/**
 * What a school document template is about (DOC-1, the template engine): a teaching post
 * (cattedra), a class, a person (incarico, funzione strumentale), a project of the PTOF, a trip
 * (uscita, viaggio), a department, a campus (plesso), the whole school. Add values at the end;
 * clients tolerate unknown ones.
 */
export const DOCUMENT_TEMPLATE_SCOPES = [
  'teaching',
  'class',
  'person',
  'project',
  'trip',
  'department',
  'campus',
  'school',
] as const;
export type DocumentTemplateScope = (typeof DOCUMENT_TEMPLATE_SCOPES)[number];

/** A template is in use until it is retired, with a reason (never deleted). */
export const DOCUMENT_TEMPLATE_STATUSES = ['active', 'retired'] as const;
export type DocumentTemplateStatus = (typeof DOCUMENT_TEMPLATE_STATUSES)[number];

/**
 * The type of a field of a template: short text, long text, number, date, one choice, several
 * choices, a table with columns, a signature, an attachment.
 */
export const TEMPLATE_FIELD_TYPES = [
  'text',
  'long_text',
  'number',
  'date',
  'choice',
  'multi_choice',
  'table',
  'signature',
  'attachment',
] as const;
export type TemplateFieldType = (typeof TEMPLATE_FIELD_TYPES)[number];

/**
 * Who fills a document of a template: the teacher of the teaching post, the coordinator of the
 * class, the class council (each teacher of the class), the person themselves, the referent of
 * the project, the leader of the trip, the coordinator of the department, the head of the campus;
 * the office and the presidenza fit every scope.
 */
export const TEMPLATE_FILLERS = [
  'teaching_teacher',
  'class_coordinator',
  'class_council',
  'person',
  'project_referent',
  'trip_leader',
  'department_coordinator',
  'campus_head',
  'office',
  'presidenza',
] as const;
export type TemplateFiller = (typeof TEMPLATE_FILLERS)[number];

/**
 * An office that receives a document inside the register: the students' office (segreteria
 * didattica), the personnel office, the presidenza, the DSGA.
 */
export const TEMPLATE_RECIPIENT_OFFICES = [
  'students_office',
  'staff_office',
  'presidenza',
  'dsga',
] as const;
export type TemplateRecipientOffice = (typeof TEMPLATE_RECIPIENT_OFFICES)[number];

/**
 * Who signs a document of a template: its author, the class coordinator, the class council, the
 * representatives of the students or of the families (programma svolto), the presidenza, the DSGA.
 */
export const TEMPLATE_SIGNERS = [
  'author',
  'class_coordinator',
  'class_council',
  'student_representatives',
  'guardian_representatives',
  'presidenza',
  'dsga',
] as const;
export type TemplateSigner = (typeof TEMPLATE_SIGNERS)[number];

/**
 * Who reads a document of a template, beyond the presidenza: only its author and its recipients,
 * the class council too, the families too.
 */
export const TEMPLATE_VISIBILITIES = [
  'author_and_recipients',
  'class_council',
  'families',
] as const;
export type TemplateVisibility = (typeof TEMPLATE_VISIBILITIES)[number];

/**
 * The deadline a template proposes (the campaign of DOC-4 may change it): none, a day of the
 * school year (31 October), some days before the event (a trip asked 15 days before).
 */
export const TEMPLATE_DEADLINE_KINDS = ['none', 'yearly', 'days_before'] as const;
export type TemplateDeadlineKind = (typeof TEMPLATE_DEADLINE_KINDS)[number];

/**
 * The school level (ordine di scuola) of a class (ORD-1, ORD-2): one register serves every level,
 * also several in the same school (istituti comprensivi e omnicomprensivi). Written on the class;
 * the plesso may give the starting value of its new classes. Add at the end, never rename:
 * clients tolerate values they do not know.
 */
export const SCHOOL_LEVELS = [
  /** Scuola dell'infanzia: sezioni, senza anno di corso (3, 4 e 5 anni anche insieme). */
  'infanzia',
  /** Scuola primaria: classi dalla 1ª alla 5ª. */
  'primaria',
  /** Scuola secondaria di primo grado (la «media»): classi dalla 1ª alla 3ª. */
  'secondaria_primo_grado',
  /** Scuola secondaria di secondo grado (licei, tecnici, professionali): dalla 1ª alla 5ª. */
  'secondaria_secondo_grado',
  /** CPIA, percorsi di alfabetizzazione e apprendimento della lingua italiana (A1, A2). */
  'cpia_alfabetizzazione',
  /** CPIA, percorsi di primo livello: primo e secondo periodo didattico. */
  'cpia_primo_livello',
  /** Istruzione degli adulti, percorsi di secondo livello: primo, secondo e terzo periodo. */
  'adulti_secondo_livello',
] as const;
export type SchoolLevel = (typeof SCHOOL_LEVELS)[number];

/**
 * What the data of a source of a document hangs on (DOC-2): the school, a teaching post, a class,
 * a person of the staff, a project, a trip. A template of a scope reads the sources of the objects
 * it reaches (`SOURCE_SCOPES_OF_TEMPLATE` in packages/domain/src/document-sources.ts).
 */
export const SOURCE_SCOPES = ['school', 'teaching', 'class', 'person', 'project', 'trip'] as const;
export type SourceScope = (typeof SOURCE_SCOPES)[number];

/** What a source returns: a text, a number, a date, a list, a table. */
export const SOURCE_VALUE_TYPES = ['text', 'number', 'date', 'list', 'table'] as const;
export type SourceValueType = (typeof SOURCE_VALUE_TYPES)[number];

/**
 * The personal data a source carries: none, names of the staff (who teaches, who accompanies), or
 * names of students (only where a template asks for them in clear and its visibility allows it).
 * No source carries health data: of the special needs, only the number.
 */
export const SOURCE_PERSONAL_DATA = ['none', 'staff_names', 'student_names'] as const;
export type SourcePersonalData = (typeof SOURCE_PERSONAL_DATA)[number];

/**
 * Who must hand in the documents of a delivery campaign (DOC-4): every teaching post of some
 * classes (the teacher of each), the coordinators of some classes, people chosen by name, the
 * referents of the projects (DOC-12). Add values at the end; clients tolerate unknown ones.
 */
export const DELIVERY_AUDIENCES = [
  'teaching_teachers',
  'class_coordinators',
  'people',
  'project_referents',
] as const;
export type DeliveryAudience = (typeof DELIVERY_AUDIENCES)[number];

/** A campaign is open until it is closed, or cancelled with a reason (never deleted). */
export const DELIVERY_CAMPAIGN_STATUSES = ['open', 'closed', 'cancelled'] as const;
export type DeliveryCampaignStatus = (typeof DELIVERY_CAMPAIGN_STATUSES)[number];

/**
 * Where one expected document of a campaign stands: not handed in yet and still in time, past the
 * deadline without it, sent back to be changed, handed in by the deadline, handed in late.
 */
export const DELIVERY_STATES = [
  'pending',
  'overdue',
  'returned',
  'delivered',
  'delivered_late',
] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];

/**
 * How the learning of a school level is evaluated (ORD-3): none (infanzia), descriptive judgements
 * on a scale (primaria), marks in tenths (secondaria). Add at the end, never rename.
 */
export const EVALUATION_FORMS = ['none', 'judgements', 'tenths'] as const;
export type EvaluationForm = (typeof EVALUATION_FORMS)[number];

/** How the behaviour of a school level is evaluated (ORD-3). Add at the end, never rename. */
export const BEHAVIOUR_FORMS = ['none', 'judgement', 'tenths'] as const;
export type BehaviourForm = (typeof BEHAVIOUR_FORMS)[number];

/**
 * What closes the last year of a school level (ORD-3): nothing (infanzia), the admission to the
 * next level (primaria), the exam of the first cycle (media), the esame di Stato (superiori), a
 * certificate of the level reached (CPIA). Add at the end, never rename.
 */
export const LEVEL_CLOSURES = [
  'none',
  'next_level',
  'first_cycle_exam',
  'state_exam',
  'level_certificate',
] as const;
export type LevelClosure = (typeof LEVEL_CLOSURES)[number];

/**
 * What the family sees of the judgements of everyday tests between one period and the next
 * (ORD-8): every judgement, only those the teacher made visible, none. Add at the end, never rename.
 */
export const FAMILY_JUDGEMENT_VISIBILITIES = ['all', 'chosen', 'none'] as const;
export type FamilyJudgementVisibility = (typeof FAMILY_JUDGEMENT_VISIBILITIES)[number];

/**
 * The genres of the teacher's drawer (TOOL-48, decision «Il cassetto del docente» of 21/11/2026):
 * a test paper of «Verifica», a lesson deck of «Lezioni» (LEZ-6), the teacher's notes on teaching
 * (TOOL-56, never about a student), a concept map (LEZ-40). Add at the end, never rename.
 */
export const DRAWER_GENRES = ['test_paper', 'lesson_deck', 'note', 'concept_map'] as const;
export type DrawerGenre = (typeof DRAWER_GENRES)[number];
