import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { STAFF_ASSIGNMENT_KINDS } from './organization';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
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
export const COMPENSATION_BASES = ['hourly', 'lump_sum'] as const;
/**
 * What the register knows that a line pays (COMP-4): meetings of recovery courses, of help desks,
 * of enrichment courses, PCTO activities as tutor, hours of cover beyond the timetable. Clients
 * tolerate values they do not know.
 */
export const REPORT_SOURCES = [
  'recovery_course',
  'help_desk',
  'enrichment',
  'pcto_tutoring',
  'cover_extra_hours',
] as const;
/** How the minutes of a proposed report become whole hours: the school's choice. */
export const REPORT_HOUR_ROUNDINGS = ['down', 'nearest', 'up'] as const;

const ReportSourcesSchema = z
  .array(z.enum(REPORT_SOURCES))
  .max(REPORT_SOURCES.length)
  .refine((s) => new Set(s).size === s.length, 'each source once');

/** Cents of euro: up to ten million euro, enough for any school fund. */
const Cents = z.number().int().min(1).max(1_000_000_000);

/** An allocation of the MOF of a school year, gross for the employee (lordo dipendente). */
export const CreateCompensationFundSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  kind: z.enum(MOF_FUND_KINDS),
  /** E.g. «FIS 2026/27», «Funzioni strumentali». */
  title: z.string().trim().min(2).max(200),
  amountCents: Cents,
  /** The ministerial note or the act of the allocation. */
  reference: z.string().trim().max(300).optional(),
});
export type CreateCompensationFund = z.infer<typeof CreateCompensationFundSchema>;

/** A motivated variation of an allocation: positive to add, negative to cut. */
export const CreateCompensationVariationSchema = z.object({
  deltaCents: z
    .number()
    .int()
    .min(-1_000_000_000)
    .max(1_000_000_000)
    .refine((v) => v !== 0, 'a variation is not zero'),
  reason: z.string().trim().min(3).max(1000),
});
export type CreateCompensationVariation = z.infer<typeof CreateCompensationVariationSchema>;

/** A line of the integrative bargaining: hours and an hourly rate, or a lump sum. */
export const CreateCompensationLineSchema = z.object({
  /** The activity or the figure, e.g. «Coordinatori di classe», «Commissione orario». */
  title: z.string().trim().min(2).max(200),
  basis: z.enum(COMPENSATION_BASES),
  hours: z.number().int().min(1).max(100_000).optional(),
  hourlyRateCents: z.number().int().min(1).max(100_000).optional(),
  lumpSumCents: Cents.optional(),
  /** What the register knows that the line pays: none when left out. */
  reportSources: ReportSourcesSchema.optional(),
});
export type CreateCompensationLine = z.infer<typeof CreateCompensationLineSchema>;

/** The school changes what the register knows that a line pays (replaces the whole list). */
export const SetLineReportSourcesSchema = z.object({ reportSources: ReportSourcesSchema });
export type SetLineReportSources = z.infer<typeof SetLineReportSourcesSchema>;

/** How the school turns the minutes of a proposed report into whole hours. */
export const CompensationReportSettingsSchema = z.object({
  hourRounding: z.enum(REPORT_HOUR_ROUNDINGS),
});
export type CompensationReportSettings = z.infer<typeof CompensationReportSettingsSchema>;

const Cancelled = z.boolean();

export const CompensationBudgetSchema = z.object({
  schoolYearId: z.string(),
  /** Hourly rates of the CCNL, gross for the employee: a starting point for the lines. */
  ccnlRates: z.array(z.object({ key: z.string(), label: z.string(), cents: z.number() })),
  /** Lordo Stato = lordo dipendente × this / 1000. */
  stateGrossFactorThousandths: z.number(),
  totals: z.object({
    budgetCents: z.number(),
    budgetStateCents: z.number(),
    distributedCents: z.number(),
    availableCents: z.number(),
    committedCents: z.number(),
    paidCents: z.number(),
  }),
  funds: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(MOF_FUND_KINDS),
      title: z.string(),
      reference: z.string().nullable(),
      /** As allocated, before the variations. */
      amountCents: z.number(),
      budgetCents: z.number(),
      budgetStateCents: z.number(),
      distributedCents: z.number(),
      availableCents: z.number(),
      /** Of accepted appointments (nomine). */
      committedCents: z.number(),
      /** Of reports paid. */
      paidCents: z.number(),
      variations: z.array(
        z.object({
          id: z.string(),
          deltaCents: z.number(),
          reason: z.string(),
          createdAt: z.string(),
          cancelled: Cancelled,
        }),
      ),
      lines: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          basis: z.enum(COMPENSATION_BASES),
          hours: z.number().nullable(),
          hourlyRateCents: z.number().nullable(),
          amountCents: z.number(),
          amountStateCents: z.number(),
          /** Of appointments issued or accepted: never beyond the amount. */
          promisedCents: z.number(),
          /** Of accepted appointments. */
          committedCents: z.number(),
          paidCents: z.number(),
          /** What the register knows that the line pays (COMP-4). */
          reportSources: z.array(z.string()),
          cancelled: Cancelled,
        }),
      ),
    }),
  ),
});
export type CompensationBudget = z.infer<typeof CompensationBudgetSchema>;

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const APPOINTMENT_STATUSES = ['issued', 'accepted', 'declined'] as const;

/**
 * Appointments (nomine) of the principal on a line of the bargaining, one per person, all alike
 * (e.g. every class coordinator): protocolled, notified, to answer by `respondBy`.
 */
export const IssueAppointmentsSchema = z.object({
  lineId: idOf('compensationLine'),
  userIds: z.array(idOf('user')).min(1).max(200),
  /** E.g. «Coordinatore di classe». */
  title: z.string().trim().min(2).max(200),
  /** The duties, as they will read them. */
  duties: z.string().trim().min(3).max(5000),
  startsOn: DateSchema,
  endsOn: DateSchema,
  basis: z.enum(COMPENSATION_BASES),
  hours: z.number().int().min(1).max(100_000).optional(),
  hourlyRateCents: z.number().int().min(1).max(100_000).optional(),
  lumpSumCents: Cents.optional(),
  respondBy: DateSchema,
  /** With a kind, the accepted appointment becomes an assignment of the organigram. */
  assignmentKind: z.enum(STAFF_ASSIGNMENT_KINDS).optional(),
});
export type IssueAppointments = z.infer<typeof IssueAppointmentsSchema>;

export const DeclineAppointmentSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});
export type DeclineAppointment = z.infer<typeof DeclineAppointmentSchema>;

export const REPORT_STATES = ['submitted', 'approved', 'rejected', 'paid'] as const;

/** The report of the activities done (rendiconto): hours by the hour, what was done always. */
export const SubmitReportSchema = z.object({
  hoursDone: z.number().int().min(0).max(100_000).optional(),
  activities: z.string().trim().min(3).max(5000),
});
export type SubmitReport = z.infer<typeof SubmitReportSchema>;

/** The principal approves an amount up to what is due (all of it by default) or rejects with a note. */
export const ReviewReportSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    approvedCents: z.number().int().min(0).max(1_000_000_000).optional(),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({ decision: z.literal('reject'), note: z.string().trim().min(3).max(1000) }),
]);
export type ReviewReport = z.infer<typeof ReviewReportSchema>;

/** The DSGA records the payment of approved reports, e.g. with the payroll run. */
export const PayReportsSchema = z.object({
  reportIds: z.array(idOf('appointmentReport')).min(1).max(500),
  paidOn: DateSchema,
  paymentReference: z.string().trim().max(300).optional(),
});
export type PayReports = z.infer<typeof PayReportsSchema>;

export const AppointmentReportSchema = z.object({
  id: z.string(),
  hoursDone: z.number().nullable(),
  activities: z.string(),
  dueCents: z.number(),
  state: z.enum(REPORT_STATES),
  submittedAt: z.string(),
  approvedCents: z.number().nullable(),
  reviewNote: z.string().nullable(),
  paidOn: z.string().nullable(),
  paymentReference: z.string().nullable(),
});
export type AppointmentReport = z.infer<typeof AppointmentReportSchema>;

export const AppointmentSchema = z.object({
  id: z.string(),
  userId: z.string(),
  displayName: z.string(),
  title: z.string(),
  duties: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  basis: z.enum(COMPENSATION_BASES),
  hours: z.number().nullable(),
  hourlyRateCents: z.number().nullable(),
  amountCents: z.number(),
  respondBy: z.string(),
  status: z.enum(APPOINTMENT_STATUSES),
  answeredAt: z.string().nullable(),
  declineReason: z.string().nullable(),
  /** E.g. «0000042/2026». */
  protocolSignature: z.string(),
  lineId: z.string(),
  lineTitle: z.string(),
  fundTitle: z.string(),
  assignmentKind: z.enum(STAFF_ASSIGNMENT_KINDS).nullable(),
  cancelled: z.boolean(),
  cancellationReason: z.string().nullable(),
  /** The latest report not withdrawn, if any. */
  report: AppointmentReportSchema.nullable(),
});
export type Appointment = z.infer<typeof AppointmentSchema>;

/**
 * The report the register proposes for an appointment (COMP-4), to correct before sending: the
 * hours, whole by the school's rounding, and the dates of what the register knows the person did,
 * of the kinds the line pays.
 */
export const SuggestedReportSchema = z.object({
  /** What the line pays, as the school chose it: empty = the register proposes nothing. */
  sources: z.array(z.string()),
  hourRounding: z.enum(REPORT_HOUR_ROUNDINGS),
  /** The period counted: from the start of the appointment to its end or today. */
  from: z.string(),
  to: z.string(),
  /** Whole hours to propose; `null` for a lump sum (no hours are reported). */
  hours: z.number().nullable(),
  minutes: z.number(),
  /** The proposal goes beyond the hours appointed: only those are paid. */
  overAppointed: z.boolean(),
  lines: z.array(
    z.object({
      source: z.string(),
      label: z.string(),
      dates: z.array(z.string()),
      minutes: z.number(),
    }),
  ),
  /** The lines as text, for «Attività svolte». Empty when the register knows nothing. */
  activities: z.string(),
});
export type SuggestedReport = z.infer<typeof SuggestedReportSchema>;

export const IssuedAppointmentsSchema = z.object({
  ids: z.array(z.string()),
  protocolSignatures: z.array(z.string()),
});

/** The settlement of the year, by person and line: approved reports, paid or still to pay. */
export const PayrollSchema = z.array(
  z.object({
    reportId: z.string(),
    userId: z.string(),
    displayName: z.string(),
    appointmentTitle: z.string(),
    lineTitle: z.string(),
    fundTitle: z.string(),
    fundKind: z.enum(MOF_FUND_KINDS),
    approvedCents: z.number(),
    approvedStateCents: z.number(),
    paidOn: z.string().nullable(),
    paymentReference: z.string().nullable(),
  }),
);
export type Payroll = z.infer<typeof PayrollSchema>;
