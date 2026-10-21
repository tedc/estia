import * as contracts from '@registro/contracts';
import * as domain from '@registro/domain';
import { describe, expect, it } from 'vitest';

// contracts depends on zod only, so it repeats the vocabularies of the domain: they must match.
describe('contracts repeat the domain vocabularies of the modules', () => {
  it.each([
    ['ASSESSMENT_KINDS', contracts.ASSESSMENT_KINDS, domain.ASSESSMENT_KINDS],
    ['COMMUNICATION_SCOPES', contracts.COMMUNICATION_SCOPES, domain.COMMUNICATION_SCOPES],
    ['CLASS_AUDIENCES', contracts.CLASS_AUDIENCES, domain.CLASS_AUDIENCES],
    ['STUDENT_PLAN_KINDS', contracts.STUDENT_PLAN_KINDS, domain.STUDENT_PLAN_KINDS],
    ['SIGNATURE_ROLES', contracts.SIGNATURE_ROLES, domain.SIGNATURE_ROLES],
    ['OUT_OF_CLASS_KINDS', contracts.OUT_OF_CLASS_KINDS, domain.OUT_OF_CLASS_KINDS],
    ['CLASS_EVENT_KINDS', contracts.CLASS_EVENT_KINDS, domain.CLASS_EVENT_KINDS],
    ['DISCIPLINARY_BODIES', contracts.DISCIPLINARY_BODIES, domain.DISCIPLINARY_BODIES],
    [
      'DISCIPLINARY_MEASURE_KINDS',
      contracts.DISCIPLINARY_MEASURE_KINDS,
      domain.DISCIPLINARY_MEASURE_KINDS,
    ],
    ['HEALTH_NOTE_KINDS', contracts.HEALTH_NOTE_KINDS, domain.HEALTH_NOTE_KINDS],
    ['PLAN_MEASURE_KINDS', contracts.PLAN_MEASURE_KINDS, domain.PLAN_MEASURE_KINDS],
    ['LESSON_TAGS', contracts.LESSON_TAGS, domain.LESSON_TAGS],
    ['CALENDAR_CLOSURE_KINDS', contracts.CALENDAR_CLOSURE_KINDS, domain.CALENDAR_CLOSURE_KINDS],
    ['FINAL_OUTCOMES', contracts.FINAL_OUTCOMES, domain.FINAL_OUTCOMES],
    ['DEFERRED_OUTCOMES', contracts.DEFERRED_OUTCOMES, domain.DEFERRED_OUTCOMES],
    ['SUPPORT_COURSE_KINDS', contracts.SUPPORT_COURSE_KINDS, domain.SUPPORT_COURSE_KINDS],
    ['SUPPORT_OUTCOMES', contracts.SUPPORT_OUTCOMES, domain.SUPPORT_OUTCOMES],
    ['ADULT_GUARDIAN_ACCESS', contracts.ADULT_GUARDIAN_ACCESS, domain.ADULT_GUARDIAN_ACCESS],
    ['CONSENT_FORM_KINDS', contracts.CONSENT_FORM_KINDS, domain.CONSENT_FORM_KINDS],
    ['CONSENT_ANSWERS', contracts.CONSENT_ANSWERS, domain.CONSENT_ANSWERS],
    ['FIELD_TRIP_KINDS', contracts.FIELD_TRIP_KINDS, domain.FIELD_TRIP_KINDS],
    ['STAFF_ABSENCE_KINDS', contracts.STAFF_ABSENCE_KINDS, domain.STAFF_ABSENCE_KINDS],
    ['HOUR_BANK_KINDS', contracts.HOUR_BANK_KINDS, domain.HOUR_BANK_KINDS],
    ['NOTIFICATION_KINDS', contracts.NOTIFICATION_KINDS, domain.NOTIFICATION_KINDS],
    ['NOTIFICATION_CHANNELS', contracts.NOTIFICATION_CHANNELS, domain.NOTIFICATION_CHANNELS],
    ['NOTIFICATION_MODES', contracts.NOTIFICATION_MODES, domain.NOTIFICATION_MODES],
    ['ATTACHMENT_OWNER_KINDS', contracts.ATTACHMENT_OWNER_KINDS, domain.ATTACHMENT_OWNER_KINDS],
    ['DOCUMENT_KINDS', contracts.DOCUMENT_KINDS, domain.DOCUMENT_KINDS],
    ['DOCUMENT_STATUSES', contracts.DOCUMENT_STATUSES, domain.DOCUMENT_STATUSES],
    ['BODY_KINDS', contracts.BODY_KINDS, domain.BODY_KINDS],
    ['BODY_MEMBER_ROLES', contracts.BODY_MEMBER_ROLES, domain.BODY_MEMBER_ROLES],
    ['ELECTORAL_CATEGORIES', contracts.ELECTORAL_CATEGORIES, domain.ELECTORAL_CATEGORIES],
    ['ANNUAL_MINUTES_BASES', contracts.ANNUAL_MINUTES_BASES, domain.ANNUAL_MINUTES_BASES],
    ['RELIGION_CHOICES', contracts.RELIGION_CHOICES, domain.RELIGION_CHOICES],
    ['EXEMPTION_KINDS', contracts.EXEMPTION_KINDS, domain.EXEMPTION_KINDS],
    [
      'STANDING_PERMISSION_KINDS',
      contracts.STANDING_PERMISSION_KINDS,
      domain.STANDING_PERMISSION_KINDS,
    ],
    [
      'ATTENDANCE_AUTHORISATIONS',
      contracts.ATTENDANCE_AUTHORISATIONS,
      domain.ATTENDANCE_AUTHORISATIONS,
    ],
  ] as const)('has the same %s', (_name, inContracts, inDomain) => {
    expect([...inContracts]).toEqual([...inDomain]);
  });
});
