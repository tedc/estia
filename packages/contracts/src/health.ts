import { z } from 'zod';

/**
 * The state of the API. `version` and `database` only where the installation shows them
 * (`HEALTH_DETAILS`, off by default in production: SEC-17); `status` always.
 */
export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string().optional(),
  database: z.enum(['ok', 'unreachable']).optional(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
