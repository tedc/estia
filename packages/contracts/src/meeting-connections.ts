import { z } from 'zod';
import { CancellationSchema } from './common';

export const CONNECTION_PROVIDERS = ['google_meet', 'microsoft_teams', 'other'] as const;

/** Column positions are zero-based; headerRow is one-based. Times must include a UTC offset. */
export const ConnectionColumnMappingSchema = z.object({
  headerRow: z.number().int().min(1).max(100).default(1),
  emailColumn: z.number().int().min(0).max(99).nullable().default(null),
  nameColumn: z.number().int().min(0).max(99).nullable().default(null),
  joinedColumn: z.number().int().min(0).max(99).nullable().default(null),
  leftColumn: z.number().int().min(0).max(99).nullable().default(null),
  durationColumn: z.number().int().min(0).max(99).nullable().default(null),
  durationUnit: z.enum(['seconds', 'minutes']).default('seconds'),
});

export const PreviewConnectionReportSchema = z.object({
  provider: z.enum(CONNECTION_PROVIDERS),
  fileName: z.string().trim().min(1).max(200),
  csv: z.string().min(1).max(100_000),
  mapping: ConnectionColumnMappingSchema,
});

export const ImportConnectionReportSchema = PreviewConnectionReportSchema.extend({
  /** The uploader checks the occurrence: a reused video link does not identify a meeting. */
  confirmedMeeting: z.literal(true),
});

export const ConnectionReportRowSchema = z.object({
  row: z.number().int(),
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  firstJoinedAt: z.string().nullable(),
  lastLeftAt: z.string().nullable(),
  durationSeconds: z.number().int().nullable(),
  attendanceId: z.string().nullable(),
  match: z.enum(['matched', 'unmatched', 'missing_email', 'ambiguous']),
  duplicate: z.boolean(),
});

export const ConnectionComparisonSchema = z.object({
  attendanceId: z.string(),
  displayName: z.string(),
  present: z.boolean().nullable(),
  source: z.string().nullable(),
  connection: z.enum(['matched', 'not_found', 'multiple_records', 'no_account', 'ambiguous']),
  firstJoinedAt: z.string().nullable(),
  lastLeftAt: z.string().nullable(),
  durationSeconds: z.number().int().nullable(),
});

export const ConnectionReportPreviewSchema = z.object({
  columns: z.array(z.string()),
  errors: z.array(z.object({ row: z.number().int(), message: z.string() })),
  rows: z.array(ConnectionReportRowSchema),
  comparison: z.array(ConnectionComparisonSchema),
  canImport: z.boolean(),
});

export const ConnectionReportSchema = z.object({
  id: z.string(),
  provider: z.enum(CONNECTION_PROVIDERS),
  fileName: z.string(),
  sha256: z.string(),
  createdAt: z.string(),
  createdBy: z.string(),
  cancellation: CancellationSchema,
});

export const ConnectionReportListSchema = z.object({
  canManage: z.boolean(),
  reports: z.array(ConnectionReportSchema),
});

export const ConnectionReportDetailSchema = z.object({
  report: ConnectionReportSchema,
  mapping: ConnectionColumnMappingSchema,
  rows: z.array(ConnectionReportRowSchema),
  comparison: z.array(ConnectionComparisonSchema),
});

export type ConnectionColumnMapping = z.infer<typeof ConnectionColumnMappingSchema>;
export type PreviewConnectionReport = z.infer<typeof PreviewConnectionReportSchema>;
export type ImportConnectionReport = z.infer<typeof ImportConnectionReportSchema>;
export type ConnectionReportPreview = z.infer<typeof ConnectionReportPreviewSchema>;
export type ConnectionReportDetail = z.infer<typeof ConnectionReportDetailSchema>;
export type ConnectionReport = z.infer<typeof ConnectionReportSchema>;
