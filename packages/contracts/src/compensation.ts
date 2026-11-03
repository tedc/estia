import { z } from 'zod';
import { idOf } from './common';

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
          cancelled: Cancelled,
        }),
      ),
    }),
  ),
});
export type CompensationBudget = z.infer<typeof CompensationBudgetSchema>;
