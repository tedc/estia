import {
  ADHESION_CHOICES,
  ADHESION_KINDS,
  ADOPTION_KINDS,
  ADOPTION_STATUSES,
  ADULT_GUARDIAN_ACCESS,
  ANNUAL_MINUTES_BASES,
  APPOINTMENT_STATUSES,
  ASSESSMENT_KINDS,
  ASSESSMENT_PAPER_RELEASES,
  ATTACHMENT_OWNER_KINDS,
  ATTENDANCE_AUTHORISATIONS,
  ATTENDANCE_KINDS,
  AVAILABILITY_KINDS,
  BODY_KINDS,
  BODY_MEMBER_ROLES,
  CALENDAR_CLOSURE_KINDS,
  CLASS_EVENT_KINDS,
  COMMUNICATION_SCOPES,
  COMMUNICATION_STATUSES,
  COMPENSATION_BASES,
  CONSENT_ANSWERS,
  CONSENT_FORM_KINDS,
  DEFERRED_OUTCOMES,
  DELIBERATION_LINK_KINDS,
  DELIBERATION_OUTCOMES,
  DELIVERY_AUDIENCES,
  DISCIPLINARY_BODIES,
  DISCIPLINARY_MEASURE_KINDS,
  DOCUMENT_KINDS,
  DOCUMENT_STATUSES,
  DOCUMENT_TEMPLATE_SCOPES,
  DRAWER_GENRES,
  ELECTORAL_CATEGORIES,
  EMPLOYMENT_KINDS,
  ENROLLMENT_END_REASONS,
  EXEMPTION_KINDS,
  FIELD_TRIP_KINDS,
  FINAL_OUTCOMES,
  GRADE_KINDS,
  GUARDIAN_RELATIONSHIPS,
  HEALTH_NOTE_KINDS,
  HOUR_BANK_KINDS,
  LESSON_TAGS,
  MOF_FUND_KINDS,
  NOTE_KINDS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  NOTIFICATION_MODES,
  OUT_OF_CLASS_KINDS,
  PAYMENT_PURPOSES,
  PERIOD_KINDS,
  PLAN_APPROVAL_STAGES,
  PLAN_SIGNATURE_KINDS,
  PROTOCOL_DIRECTIONS,
  PUBLIC_NOTICE_KINDS,
  RELIGION_CHOICES,
  RESOURCE_BOOKING_STATUSES,
  RESOURCE_KINDS,
  ROLES,
  SCHOOL_LEVELS,
  SCHOOL_PROFILES,
  SIGNATURE_ROLES,
  STAFF_ABSENCE_KINDS,
  STAFF_ASSIGNMENT_KINDS,
  STAFF_CERTIFICATE_FORMS,
  STAFF_CERTIFICATE_KINDS,
  STAFF_QUALIFICATIONS,
  STAFF_REQUEST_KINDS,
  STAFF_REQUEST_STATUSES,
  STANDING_PERMISSION_KINDS,
  STUDENT_PLAN_KINDS,
  STUDY_GROUP_KINDS,
  SUBSTITUTION_KINDS,
  SUPPORT_COURSE_KINDS,
  SUPPORT_OUTCOMES,
  TEACHING_KINDS,
  TEXTBOOK_AID_KINDS,
  TEXTBOOK_COPY_CONDITIONS,
  TEXTBOOK_FORMATS,
  TEXTBOOK_LOAN_REQUEST_STATUSES,
  TIMETABLE_DRAFT_STATUSES,
  VOTE_CHOICES,
  VOTING_MODES,
} from '@registro/domain';
import { pgEnum } from 'drizzle-orm/pg-core';

// Values come from packages/domain/src/vocabulary.ts: add-only, like the API.
export const roleEnum = pgEnum('role', ROLES);
export const periodKindEnum = pgEnum('period_kind', PERIOD_KINDS);
export const studyGroupKindEnum = pgEnum('study_group_kind', STUDY_GROUP_KINDS);
export const teachingKindEnum = pgEnum('teaching_kind', TEACHING_KINDS);
export const gradeKindEnum = pgEnum('grade_kind', GRADE_KINDS);
export const attendanceKindEnum = pgEnum('attendance_kind', ATTENDANCE_KINDS);
export const noteKindEnum = pgEnum('note_kind', NOTE_KINDS);
export const guardianRelationshipEnum = pgEnum('guardian_relationship', GUARDIAN_RELATIONSHIPS);
export const assessmentKindEnum = pgEnum('assessment_kind', ASSESSMENT_KINDS);
export const assessmentPaperReleaseEnum = pgEnum(
  'assessment_paper_release',
  ASSESSMENT_PAPER_RELEASES,
);
export const communicationScopeEnum = pgEnum('communication_scope', COMMUNICATION_SCOPES);
export const studentPlanKindEnum = pgEnum('student_plan_kind', STUDENT_PLAN_KINDS);
export const signatureRoleEnum = pgEnum('signature_role', SIGNATURE_ROLES);
export const attendanceAuthorisationEnum = pgEnum(
  'attendance_authorisation',
  ATTENDANCE_AUTHORISATIONS,
);
export const outOfClassKindEnum = pgEnum('out_of_class_kind', OUT_OF_CLASS_KINDS);
export const religionChoiceEnum = pgEnum('religion_choice', RELIGION_CHOICES);
export const exemptionKindEnum = pgEnum('exemption_kind', EXEMPTION_KINDS);
export const standingPermissionKindEnum = pgEnum(
  'standing_permission_kind',
  STANDING_PERMISSION_KINDS,
);
export const classEventKindEnum = pgEnum('class_event_kind', CLASS_EVENT_KINDS);
export const disciplinaryBodyEnum = pgEnum('disciplinary_body', DISCIPLINARY_BODIES);
export const disciplinaryMeasureKindEnum = pgEnum(
  'disciplinary_measure_kind',
  DISCIPLINARY_MEASURE_KINDS,
);
export const lessonTagEnum = pgEnum('lesson_tag', LESSON_TAGS);
export const healthNoteKindEnum = pgEnum('health_note_kind', HEALTH_NOTE_KINDS);
export const calendarClosureKindEnum = pgEnum('calendar_closure_kind', CALENDAR_CLOSURE_KINDS);
export const annualMinutesBasisEnum = pgEnum('annual_minutes_basis', ANNUAL_MINUTES_BASES);
export const finalOutcomeEnum = pgEnum('final_outcome', FINAL_OUTCOMES);
export const deferredOutcomeEnum = pgEnum('deferred_outcome', DEFERRED_OUTCOMES);
export const supportCourseKindEnum = pgEnum('support_course_kind', SUPPORT_COURSE_KINDS);
export const supportOutcomeEnum = pgEnum('support_outcome', SUPPORT_OUTCOMES);
export const adultGuardianAccessEnum = pgEnum('adult_guardian_access', ADULT_GUARDIAN_ACCESS);
export const consentFormKindEnum = pgEnum('consent_form_kind', CONSENT_FORM_KINDS);
export const consentAnswerEnum = pgEnum('consent_answer', CONSENT_ANSWERS);
export const fieldTripKindEnum = pgEnum('field_trip_kind', FIELD_TRIP_KINDS);
export const staffAbsenceKindEnum = pgEnum('staff_absence_kind', STAFF_ABSENCE_KINDS);
export const hourBankKindEnum = pgEnum('hour_bank_kind', HOUR_BANK_KINDS);
export const substitutionKindEnum = pgEnum('substitution_kind', SUBSTITUTION_KINDS);
export const notificationKindEnum = pgEnum('notification_kind', NOTIFICATION_KINDS);
export const notificationChannelEnum = pgEnum('notification_channel', NOTIFICATION_CHANNELS);
export const notificationModeEnum = pgEnum('notification_mode', NOTIFICATION_MODES);
export const attachmentOwnerKindEnum = pgEnum('attachment_owner_kind', ATTACHMENT_OWNER_KINDS);
export const documentKindEnum = pgEnum('document_kind', DOCUMENT_KINDS);
export const documentStatusEnum = pgEnum('document_status', DOCUMENT_STATUSES);
export const bodyKindEnum = pgEnum('body_kind', BODY_KINDS);
export const bodyMemberRoleEnum = pgEnum('body_member_role', BODY_MEMBER_ROLES);
export const electoralCategoryEnum = pgEnum('electoral_category', ELECTORAL_CATEGORIES);
export const enrollmentEndReasonEnum = pgEnum('enrollment_end_reason', ENROLLMENT_END_REASONS);
export const resourceKindEnum = pgEnum('resource_kind', RESOURCE_KINDS);
export const resourceBookingStatusEnum = pgEnum(
  'resource_booking_status',
  RESOURCE_BOOKING_STATUSES,
);
export const adoptionKindEnum = pgEnum('adoption_kind', ADOPTION_KINDS);
export const adoptionStatusEnum = pgEnum('adoption_status', ADOPTION_STATUSES);
export const textbookFormatEnum = pgEnum('textbook_format', TEXTBOOK_FORMATS);
export const textbookCopyConditionEnum = pgEnum(
  'textbook_copy_condition',
  TEXTBOOK_COPY_CONDITIONS,
);
export const textbookLoanRequestStatusEnum = pgEnum(
  'textbook_loan_request_status',
  TEXTBOOK_LOAN_REQUEST_STATUSES,
);
export const textbookAidKindEnum = pgEnum('textbook_aid_kind', TEXTBOOK_AID_KINDS);
export const communicationStatusEnum = pgEnum('communication_status', COMMUNICATION_STATUSES);
export const adhesionKindEnum = pgEnum('adhesion_kind', ADHESION_KINDS);
export const adhesionChoiceEnum = pgEnum('adhesion_choice', ADHESION_CHOICES);
export const planApprovalStageEnum = pgEnum('plan_approval_stage', PLAN_APPROVAL_STAGES);
export const planSignatureKindEnum = pgEnum('plan_signature_kind', PLAN_SIGNATURE_KINDS);
export const deliberationOutcomeEnum = pgEnum('deliberation_outcome', DELIBERATION_OUTCOMES);
export const deliberationLinkKindEnum = pgEnum('deliberation_link_kind', DELIBERATION_LINK_KINDS);
export const voteChoiceEnum = pgEnum('vote_choice', VOTE_CHOICES);
export const votingModeEnum = pgEnum('voting_mode', VOTING_MODES);
export const protocolDirectionEnum = pgEnum('protocol_direction', PROTOCOL_DIRECTIONS);
export const publicNoticeKindEnum = pgEnum('public_notice_kind', PUBLIC_NOTICE_KINDS);
export const staffCertificateKindEnum = pgEnum('staff_certificate_kind', STAFF_CERTIFICATE_KINDS);
export const staffCertificateFormEnum = pgEnum('staff_certificate_form', STAFF_CERTIFICATE_FORMS);
export const staffRequestKindEnum = pgEnum('staff_request_kind', STAFF_REQUEST_KINDS);
export const staffRequestStatusEnum = pgEnum('staff_request_status', STAFF_REQUEST_STATUSES);
export const paymentPurposeEnum = pgEnum('payment_purpose', PAYMENT_PURPOSES);
export const staffAssignmentKindEnum = pgEnum('staff_assignment_kind', STAFF_ASSIGNMENT_KINDS);
export const mofFundKindEnum = pgEnum('mof_fund_kind', MOF_FUND_KINDS);
export const appointmentStatusEnum = pgEnum('appointment_status', APPOINTMENT_STATUSES);
export const compensationBasisEnum = pgEnum('compensation_basis', COMPENSATION_BASES);
export const staffQualificationEnum = pgEnum('staff_qualification', STAFF_QUALIFICATIONS);
export const employmentKindEnum = pgEnum('employment_kind', EMPLOYMENT_KINDS);
export const schoolProfileEnum = pgEnum('school_profile', SCHOOL_PROFILES);
export const timetableDraftStatusEnum = pgEnum('timetable_draft_status', TIMETABLE_DRAFT_STATUSES);
export const availabilityKindEnum = pgEnum('availability_kind', AVAILABILITY_KINDS);
export const documentTemplateScopeEnum = pgEnum(
  'document_template_scope',
  DOCUMENT_TEMPLATE_SCOPES,
);
export const schoolLevelEnum = pgEnum('school_level', SCHOOL_LEVELS);
export const deliveryAudienceEnum = pgEnum('delivery_audience', DELIVERY_AUDIENCES);
export const drawerGenreEnum = pgEnum('drawer_genre', DRAWER_GENRES);
