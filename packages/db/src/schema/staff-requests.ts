import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { communications } from './communications';
import {
  employmentKindEnum,
  roleEnum,
  staffQualificationEnum,
  staffRequestKindEnum,
  staffRequestStatusEnum,
} from './enums';
import { protocolEntries } from './protocol';
import { hourBankEntries, staffAbsences } from './staff';
import { campuses } from './structure';
import { users } from './users';

/**
 * A delegation of the principal (D.Lgs. 165/2001, art. 25, c. 5, PERS-5): in writing, to a named
 * person (the vicario, or a role the school allows: `schools.delegate_roles`), for one power
 * (`DELEGABLE_CAPABILITIES` of the domain) between two dates, with the protocol number of the act
 * when there is one. While in force the delegate exercises that power like the principal, who
 * keeps it. An act: given by the principal, revoked by cancellation, never edited.
 */
export const principalDelegations = pgTable(
  'principal_delegations',
  {
    ...tenantColumns(),
    principalId: text('principal_id')
      .notNull()
      .references(() => users.id),
    delegateId: text('delegate_id')
      .notNull()
      .references(() => users.id),
    capability: text('capability').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    // The protocol number of the written act, «0000042/2026», if the school registered it.
    protocolSignature: text('protocol_signature'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('principal_delegations', t),
    index('principal_delegations_delegate_idx').on(t.delegateId, t.capability),
    check('principal_delegations_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check(
      'principal_delegations_capability_check',
      sql`${t.capability} in ('staff_requests.decide_teachers')`,
    ),
    check('principal_delegations_self_check', sql`${t.delegateId} <> ${t.principalId}`),
    check(
      'principal_delegations_protocol_check',
      sql`${t.protocolSignature} is null or btrim(${t.protocolSignature}) <> ''`,
    ),
  ],
);

/**
 * A request of the personnel desk (sportello): ferie, a permit, a leave, an illness notice (with
 * the number of the telematic certificate at most, never the diagnosis), a strike. Registered in
 * the incoming protocol when submitted; decided once by the principal or the DSGA, which turns it
 * into a staff absence (and minutes owed, for a short permit); an illness notice or a strike is
 * recorded at once. Withdrawn by its applicant, by cancellation, while pending. The kind is
 * restricted to the applicant and the administration.
 */
export const staffRequests = pgTable(
  'staff_requests',
  {
    ...tenantColumns(),
    applicantId: text('applicant_id')
      .notNull()
      .references(() => users.id),
    kind: staffRequestKindEnum('kind').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    fromSlot: smallint('from_slot'),
    toSlot: smallint('to_slot'),
    // A short permit: the minutes owed, to be recovered.
    minutes: smallint('minutes'),
    reason: text('reason'),
    // An illness: the number of the telematic certificate (INPS), if already known.
    certificateProtocol: text('certificate_protocol'),
    // A strike: the circular that asked for the adhesion.
    communicationId: text('communication_id'),
    // Fixed at submission by the school's choice (schools.staff_*_decider): the principal, the
    // DSGA, or the vicario on the principal's delegation.
    deciderRole: roleEnum('decider_role').notNull(),
    status: staffRequestStatusEnum('status').notNull().default('pending'),
    protocolEntryId: text('protocol_entry_id').notNull(),
    decidedBy: text('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    decisionProtocolEntryId: text('decision_protocol_entry_id'),
    staffAbsenceId: text('staff_absence_id'),
    hourBankEntryId: text('hour_bank_entry_id'),
    // On what ground it was decided (PERS-5, `StaffDecisionGround`): `own` power, the school's
    // `standing` choice of the vicario (CONF-1), a dated `delegation` (then its id). Null on the
    // requests decided before 8/11 and on those not decided.
    decisionGround: text('decision_ground'),
    decisionDelegationId: text('decision_delegation_id'),
    // Where it was submitted (HYB-9): 'register' by the applicant, or 'paper', the form handed in
    // at the office, recorded for the applicant by `recordedBy` with the day it was handed in.
    // Values are added, never renamed.
    channel: text('channel').notNull().default('register'),
    submittedOn: date('submitted_on'),
    recordedBy: text('recorded_by').references(() => users.id),
    // Where it was decided (HYB-9): 'register' by who decides, or 'paper', the decision written on
    // the form by `decidedBy` on `decidedOn` and recorded by `decisionRecordedBy`. Null on the
    // requests not decided and on those decided before 8/11.
    decisionChannel: text('decision_channel'),
    decidedOn: date('decided_on'),
    decisionRecordedBy: text('decision_recorded_by').references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_requests', t),
    check(
      'staff_requests_channel_check',
      sql`(${t.channel} = 'register' and ${t.submittedOn} is null and ${t.recordedBy} is null)
        or (${t.channel} = 'paper' and ${t.submittedOn} is not null and ${t.recordedBy} is not null)`,
    ),
    check(
      'staff_requests_decision_channel_check',
      sql`(${t.decisionChannel} is null and ${t.decidedOn} is null and ${t.decisionRecordedBy} is null)
        or (${t.decisionChannel} = 'register' and ${t.status} in ('approved', 'rejected') and ${t.decidedOn} is null and ${t.decisionRecordedBy} is null)
        or (${t.decisionChannel} = 'paper' and ${t.status} in ('approved', 'rejected') and ${t.decidedOn} is not null and ${t.decisionRecordedBy} is not null)`,
    ),
    check(
      'staff_requests_decision_ground_check',
      sql`(${t.decisionDelegationId} is null and (${t.decisionGround} is null or ${t.decisionGround} in ('own', 'standing')))
        or (${t.decisionDelegationId} is not null and ${t.decisionGround} = 'delegation')`,
    ),
    sameSchool(
      'staff_requests_delegation_fk',
      { schoolId: t.schoolId, column: t.decisionDelegationId },
      principalDelegations,
    ),
    index('staff_requests_applicant_idx').on(t.applicantId),
    index('staff_requests_pending_idx').on(t.deciderRole).where(sql`${t.status} = 'pending'`),
    check('staff_requests_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check(
      'staff_requests_slots_check',
      sql`(${t.fromSlot} is null and ${t.toSlot} is null) or (${t.fromSlot} is not null and ${t.toSlot} is not null and ${t.fromSlot} between 1 and 12 and ${t.fromSlot} <= ${t.toSlot} and ${t.startsOn} = ${t.endsOn})`,
    ),
    check(
      'staff_requests_minutes_check',
      sql`(${t.kind} = 'short_permit' and ${t.minutes} is not null and ${t.minutes} > 0 and ${t.fromSlot} is not null) or (${t.kind} <> 'short_permit' and ${t.minutes} is null)`,
    ),
    // No reason (and so no health detail) for an illness or a permit of L. 104/1992.
    check(
      'staff_requests_reason_check',
      sql`${t.reason} is null or (${t.kind} not in ('illness', 'law_104_permit') and btrim(${t.reason}) <> '')`,
    ),
    check(
      'staff_requests_certificate_check',
      sql`${t.certificateProtocol} is null or (${t.kind} = 'illness' and ${t.certificateProtocol} ~ '^[0-9A-Za-z-]{4,40}$')`,
    ),
    check(
      'staff_requests_communication_check',
      sql`${t.communicationId} is null or ${t.kind} = 'strike'`,
    ),
    check(
      'staff_requests_decider_check',
      sql`${t.deciderRole} in ('principal', 'dsga', 'vice_principal')`,
    ),
    check(
      'staff_requests_status_check',
      sql`(${t.kind} in ('illness', 'strike')) = (${t.status} = 'recorded')`,
    ),
    check(
      'staff_requests_decision_check',
      sql`(${t.status} in ('pending', 'recorded') and ${t.decidedBy} is null and ${t.decidedAt} is null and ${t.decisionReason} is null and ${t.decisionProtocolEntryId} is null)
        or (${t.status} in ('approved', 'rejected') and ${t.decidedBy} is not null and ${t.decidedAt} is not null and ${t.decisionProtocolEntryId} is not null)`,
    ),
    check(
      'staff_requests_rejection_check',
      sql`${t.status} <> 'rejected' or (${t.decisionReason} is not null and btrim(${t.decisionReason}) <> '')`,
    ),
    check(
      'staff_requests_absence_check',
      // A certificate approved (PERS-11) is issued by the office: it records no absence.
      sql`(${t.status} = 'recorded' or (${t.status} = 'approved' and ${t.kind}::text <> 'certificate')) = (${t.staffAbsenceId} is not null)`,
    ),
    check(
      'staff_requests_hour_bank_check',
      sql`(${t.status} = 'approved' and ${t.kind} = 'short_permit') = (${t.hourBankEntryId} is not null)`,
    ),
    check(
      'staff_requests_withdrawal_check',
      sql`${t.cancelledAt} is null or ${t.status} = 'pending'`,
    ),
    sameSchool(
      'staff_requests_communication_fk',
      { schoolId: t.schoolId, column: t.communicationId },
      communications,
    ),
    sameSchool(
      'staff_requests_protocol_fk',
      { schoolId: t.schoolId, column: t.protocolEntryId },
      protocolEntries,
    ),
    sameSchool(
      'staff_requests_decision_protocol_fk',
      { schoolId: t.schoolId, column: t.decisionProtocolEntryId },
      protocolEntries,
    ),
    sameSchool(
      'staff_requests_absence_fk',
      { schoolId: t.schoolId, column: t.staffAbsenceId },
      staffAbsences,
    ),
    sameSchool(
      'staff_requests_hour_bank_fk',
      { schoolId: t.schoolId, column: t.hourBankEntryId },
      hourBankEntries,
    ),
  ],
);

/**
 * The decree of an absence (PERS-12): issued by the office for an approved or recorded request,
 * registered in the outgoing protocol (reserved to the applicant) and filed in the personal file.
 * The PDF lives in the storage under a key the server made, its SHA-256 on the protocol entry too.
 * One per request; an act, never edited nor deleted.
 */
export const staffDecrees = pgTable(
  'staff_decrees',
  {
    ...tenantColumns(),
    staffRequestId: text('staff_request_id').notNull(),
    protocolEntryId: text('protocol_entry_id').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    storageKey: text('storage_key').notNull(),
    issuedBy: text('issued_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('staff_decrees', t),
    unique('staff_decrees_request_unique').on(t.schoolId, t.staffRequestId),
    unique('staff_decrees_storage_key_unique').on(t.storageKey),
    check('staff_decrees_size_check', sql`${t.sizeBytes} > 0`),
    check('staff_decrees_sha256_check', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('staff_decrees_key_check', sql`${t.storageKey} ~ '^[a-z0-9_/]+$'`),
    sameSchool(
      'staff_decrees_request_fk',
      { schoolId: t.schoolId, column: t.staffRequestId },
      staffRequests,
    ),
    sameSchool(
      'staff_decrees_protocol_fk',
      { schoolId: t.schoolId, column: t.protocolEntryId },
      protocolEntries,
    ),
  ],
);

/**
 * What a person's contract says about their leave (PERS-4): the first day of service (30 days of
 * ferie in the first three years), the weekly hours (the yearly ceiling of short permits) and the
 * part-time share (ferie in proportion). Recorded by the office from `validFrom`; a new row replaces
 * the older one, which stays; a wrong row is cancelled, never edited.
 */
export const staffContracts = pgTable(
  'staff_contracts',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    validFrom: date('valid_from').notNull(),
    serviceStartOn: date('service_start_on'),
    weeklyMinutes: smallint('weekly_minutes'),
    partTimePercent: smallint('part_time_percent').notNull().default(100),
    // The legal position (PERS-8): all optional, the rows of PERS-4 do not have them.
    qualification: staffQualificationEnum('qualification'),
    employmentKind: employmentKindEnum('employment_kind'),
    // Classe di concorso, e.g. «A-12», «B-20», «ADSS» for support.
    competitionClass: text('competition_class'),
    campusId: text('campus_id'),
    serviceEndOn: date('service_end_on'),
    endReason: text('end_reason'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_contracts', t),
    index('staff_contracts_user_idx').on(t.userId, t.validFrom),
    check(
      'staff_contracts_weekly_minutes_check',
      sql`${t.weeklyMinutes} is null or ${t.weeklyMinutes} between 60 and 3000`,
    ),
    check('staff_contracts_part_time_check', sql`${t.partTimePercent} between 1 and 100`),
    check(
      'staff_contracts_service_end_check',
      sql`${t.serviceEndOn} is null or ${t.serviceStartOn} is null or ${t.serviceEndOn} >= ${t.serviceStartOn}`,
    ),
    sameSchool('staff_contracts_campus_fk', { schoolId: t.schoolId, column: t.campusId }, campuses),
  ],
);

/** A degree or title of a member of the personnel (titolo di studio), for the personal file. */
export const staffDegrees = pgTable(
  'staff_degrees',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    // E.g. «Laurea magistrale in Storia dell'arte», «Diploma di tecnico dei servizi di sala».
    title: text('title').notNull(),
    institution: text('institution'),
    year: smallint('year'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_degrees', t),
    index('staff_degrees_user_idx').on(t.userId),
    check('staff_degrees_title_check', sql`btrim(${t.title}) <> ''`),
    check('staff_degrees_year_check', sql`${t.year} is null or ${t.year} between 1940 and 2100`),
  ],
);
