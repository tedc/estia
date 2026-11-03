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
});
export type CreateCompensationLine = z.infer<typeof CreateCompensationLineSchema>;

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
});
export type Appointment = z.infer<typeof AppointmentSchema>;

export const IssuedAppointmentsSchema = z.object({
  ids: z.array(z.string()),
  protocolSignatures: z.array(z.string()),
});
