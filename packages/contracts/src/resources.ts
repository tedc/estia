import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const RESOURCE_KINDS = ['room', 'lab', 'gym', 'device', 'other'] as const;
// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const RESOURCE_BOOKING_STATUSES = ['pending', 'approved'] as const;

const Instant = z.iso.datetime({ offset: true });

export const CreateResourceSchema = z.object({
  kind: z.enum(RESOURCE_KINDS),
  name: z.string().trim().min(2).max(200),
  campusId: idOf('campus').optional(),
  capacity: z.number().int().min(1).max(1000).optional(),
  /** Its bookings wait for the school's approval. */
  needsApproval: z.boolean().default(false),
});

/** The administration says whether the bookings of a resource wait for approval. */
export const ResourceApprovalSchema = z.object({ needsApproval: z.boolean() });

export const ResourceSchema = z.object({
  id: z.string(),
  kind: z.enum(RESOURCE_KINDS),
  name: z.string(),
  campusId: z.string().nullable(),
  capacity: z.number().nullable(),
  needsApproval: z.boolean(),
  cancellation: CancellationSchema,
});

export const BookResourceSchema = z.object({
  startsAt: Instant,
  endsAt: Instant,
  purpose: z.string().trim().min(3).max(300),
  classGroupId: idOf('classGroup').optional(),
  /** The same hour every week up to `until` (included): all booked or none (409 `overlaps`). */
  repeat: z.object({ every: z.literal('week'), until: DateSchema }).optional(),
});

/** A booking made: `ids` lists every week of a weekly one (`id` is the first). */
export const BookedResourceSchema = z.object({
  id: z.string(),
  ids: z.array(z.string()),
  status: z.enum(RESOURCE_BOOKING_STATUSES),
});

/** A booking refused by who approves it: cancelled with the reason. */
export const RejectBookingSchema = z.object({ reason: z.string().trim().min(3).max(500) });

export const ResourceBookingSchema = z.object({
  id: z.string(),
  resourceId: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  purpose: z.string(),
  classGroupId: z.string().nullable(),
  bookedBy: z.string(),
  bookedByName: z.string(),
  seriesId: z.string().nullable(),
  /** Clients tolerate statuses they do not know yet. */
  status: z.enum(RESOURCE_BOOKING_STATUSES).or(z.string()),
  approvedBy: z.string().nullable(),
  approvedAt: z.string().nullable(),
  cancellation: CancellationSchema,
});

/** A booking waiting for approval, with the resource it is for. */
export const PendingBookingSchema = ResourceBookingSchema.extend({ resourceName: z.string() });

export type CreateResource = z.infer<typeof CreateResourceSchema>;
export type Resource = z.infer<typeof ResourceSchema>;
export type BookResource = z.infer<typeof BookResourceSchema>;
export type ResourceBooking = z.infer<typeof ResourceBookingSchema>;
export type ResourceApproval = z.infer<typeof ResourceApprovalSchema>;
export type BookedResource = z.infer<typeof BookedResourceSchema>;
export type RejectBooking = z.infer<typeof RejectBookingSchema>;
export type PendingBooking = z.infer<typeof PendingBookingSchema>;
