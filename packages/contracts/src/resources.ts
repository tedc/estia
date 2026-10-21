import { z } from 'zod';
import { CancellationSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const RESOURCE_KINDS = ['room', 'lab', 'gym', 'device', 'other'] as const;

const Instant = z.iso.datetime({ offset: true });

export const CreateResourceSchema = z.object({
  kind: z.enum(RESOURCE_KINDS),
  name: z.string().trim().min(2).max(200),
  campusId: idOf('campus').optional(),
  capacity: z.number().int().min(1).max(1000).optional(),
});

export const ResourceSchema = z.object({
  id: z.string(),
  kind: z.enum(RESOURCE_KINDS),
  name: z.string(),
  campusId: z.string().nullable(),
  capacity: z.number().nullable(),
  cancellation: CancellationSchema,
});

export const BookResourceSchema = z.object({
  startsAt: Instant,
  endsAt: Instant,
  purpose: z.string().trim().min(3).max(300),
  classGroupId: idOf('classGroup').optional(),
});

export const ResourceBookingSchema = z.object({
  id: z.string(),
  resourceId: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  purpose: z.string(),
  classGroupId: z.string().nullable(),
  bookedBy: z.string(),
  bookedByName: z.string(),
  cancellation: CancellationSchema,
});

export type CreateResource = z.infer<typeof CreateResourceSchema>;
export type Resource = z.infer<typeof ResourceSchema>;
export type BookResource = z.infer<typeof BookResourceSchema>;
export type ResourceBooking = z.infer<typeof ResourceBookingSchema>;
